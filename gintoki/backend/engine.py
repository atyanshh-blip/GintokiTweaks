"""Tweak execution engine: apply actions, record original values, revert cleanly."""
import base64
import json
import os
import re
import socket
import time

from . import store
from .winutil import (flush_dns, is_admin, reg_backup_item, reg_delete_value, reg_enum_values, reg_exists,
                      reg_read, reg_restore_item, reg_subkeys, reg_write, run, run_ps, run_ps_json)

HIGH_PERF_GUID = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
ULTIMATE_GUID = "e9a42b02-d5df-448d-aa00-03f14749eb61"
ADAPTER_CLASS = r"SYSTEM\CurrentControlSet\Control\Class\{4d36e972-e325-11ce-bfc1-08002be10318}"

SVC_START_ARG = {0: "boot", 1: "system", 2: "auto", 3: "demand", 4: "disabled"}

NETSH_LABELS = {
    ("tcp", "rss"): "Receive-Side Scaling State",
    ("tcp", "timestamps"): "RFC 1323 Timestamps",
    ("tcp", "ecncapability"): "ECN Capability",
    ("tcp", "autotuninglevel"): "Receive Window Auto-Tuning Level",
    ("tcp", "maxsynretransmissions"): "Max SYN Retransmissions",
    ("ip", "taskoffload"): "Task Offload",
}

DOH_SERVERS = [
    ("1.1.1.1", "https://cloudflare-dns.com/dns-query"),
    ("1.0.0.1", "https://cloudflare-dns.com/dns-query"),
    ("8.8.8.8", "https://dns.google/dns-query"),
    ("8.8.4.4", "https://dns.google/dns-query"),
    ("9.9.9.9", "https://dns.quad9.net/dns-query"),
    ("149.112.112.112", "https://dns.quad9.net/dns-query"),
]

TELEMETRY_HOSTS = [
    "v10.events.data.microsoft.com", "v20.events.data.microsoft.com",
    "dc.services.visualstudio.com", "settings-win.data.microsoft.com",
    "watson.telemetry.microsoft.com", "vortex-win.data.microsoft.com",
]


class ActionError(Exception):
    pass


def _as_list(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def _b64json(obj):
    return base64.b64encode(json.dumps(obj).encode("utf-8")).decode("ascii")


def _ps_data_loader(obj):
    return "$__j=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + _b64json(obj) + "')); $data=$__j|ConvertFrom-Json; "


def _cmd_error(rc, out, err, fallback="Command failed"):
    msg = (err or out or "").strip().replace("\r", "")
    if len(msg) > 400:
        msg = msg[:400] + "…"
    return ActionError(msg or f"{fallback} (exit {rc})")


# ───────────────────────── apply handlers ─────────────────────────

def _apply_one(a):
    t = a["t"]

    if t == "reg":
        item = reg_backup_item(a["hive"], a["path"], a["name"])
        reg_write(a["hive"], a["path"], a["name"], a["value"], a.get("type", "sz"))
        return [item]

    if t == "reg_enum":
        parent = a["parent"]
        prefix = a.get("prefix", "{")
        subs = [s for s in reg_subkeys(a["hive"], parent) if s.startswith(prefix)]
        if not subs:
            raise ActionError(f"No matching interfaces found under {parent}")
        items = []
        for s in subs:
            p = parent + "\\" + s
            items.append(reg_backup_item(a["hive"], p, a["name"]))
            reg_write(a["hive"], p, a["name"], a["value"], a.get("type", "dword"))
        return items

    if t == "reg_adapters":
        items = []
        for s in reg_subkeys("HKLM", ADAPTER_CLASS):
            if not re.fullmatch(r"\d{4}", s):
                continue
            p = ADAPTER_CLASS + "\\" + s
            vals = reg_enum_values("HKLM", p)
            if "DriverDesc" not in vals:
                continue
            items.append(reg_backup_item("HKLM", p, a["name"]))
            reg_write("HKLM", p, a["name"], a["value"], a.get("type", "dword"))
        if not items:
            raise ActionError("No network adapters found in the registry")
        return items

    if t == "svc":
        name = a["name"]
        key = r"SYSTEM\CurrentControlSet\Services" + "\\" + name
        st = reg_read("HKLM", key, "Start")
        if not st["existed"]:
            raise ActionError(f"Service '{name}' was not found on this system")
        rc, out, _ = run(["sc.exe", "query", name])
        running = "RUNNING" in out.upper()
        rc2, o2, e2 = run(["sc.exe", "config", name, "start=", SVC_START_ARG.get(a["start"], "disabled")])
        if rc2 != 0:
            raise _cmd_error(rc2, o2, e2, f"Could not configure service {name}")
        if "STOPPED" not in out.upper() and running:
            run(["sc.exe", "stop", name], timeout=25)
        return [{"kind": "svc", "name": name, "start": int(st["value"]), "running": running}]

    if t == "fsutil":
        key = a["key"]
        rc, out, err = run(["fsutil.exe", "behavior", "query", key])
        m = re.search(r"=\s*(\d+)", out)
        orig = m.group(1) if m else a.get("default", "0")
        rc, out, err = run(["fsutil.exe", "behavior", "set", key, str(a["value"])])
        if rc != 0:
            raise _cmd_error(rc, out, err, f"fsutil could not set {key}")
        return [{"kind": "fsutil", "key": key, "value": orig}]

    if t == "netsh_global":
        space = a.get("space", "tcp")
        label = NETSH_LABELS.get((space, a["key"]))
        rc, out, err = run(["netsh.exe", "int", space, "show", "global"])
        orig = a.get("default")
        if label:
            m = re.search(re.escape(label) + r"\s*:\s*(\S+)", out)
            if m:
                orig = m.group(1).strip()
        rc, out, err = run(["netsh.exe", "int", space, "set", "global", f"{a['key']}={a['value']}"])
        if rc != 0:
            raise _cmd_error(rc, out, err, f"netsh could not set {a['key']}")
        return [{"kind": "netsh", "space": space, "key": a["key"], "value": orig or a.get("default", "")}]

    if t == "powercfg":
        rc, out, err = run(["powercfg.exe", "/getactivescheme"])
        m = re.search(r"([0-9a-fA-F]{8}-[0-9a-fA-F-]{27,})", out)
        if not m:
            raise ActionError("Could not read the active power scheme")
        guid = m.group(1)
        ac, dc = _powercfg_query(guid, a["sub"], a["setting"])
        had = ac is not None
        ok_ac = _powercfg_set(guid, a["sub"], a["setting"], "ac", a["ac"]) if a.get("ac") is not None else True
        ok_dc = _powercfg_set(guid, a["sub"], a["setting"], "dc", a["dc"]) if a.get("dc") is not None else True
        if not ok_ac and not ok_dc:
            raise ActionError("This power setting is not available on your system's active power plan")
        run(["powercfg.exe", "/setactive", guid])
        return [{"kind": "powercfg", "sub": a["sub"], "setting": a["setting"], "ac": ac, "dc": dc, "had": had,
                 "default_ac": a.get("default_ac"), "default_dc": a.get("default_dc")}]

    if t == "power_plan":
        plan = a["plan"]
        rc, out, err = run(["powercfg.exe", "/getactivescheme"])
        m = re.search(r"([0-9a-fA-F]{8}-[0-9a-fA-F-]{27,})", out)
        if not m:
            raise ActionError("Could not read the active power scheme")
        orig = m.group(1)
        target = HIGH_PERF_GUID if plan == "high" else ULTIMATE_GUID
        rc, out, err = run(["powercfg.exe", "/list"])
        if target.lower() not in out.lower():
            if plan == "ultimate":
                run(["powercfg.exe", "-duplicatescheme", ULTIMATE_GUID])
                rc, out, err = run(["powercfg.exe", "/list"])
            if target.lower() not in out.lower():
                raise ActionError("The Ultimate Performance power plan is not available on this Windows edition")
        rc, out, err = run(["powercfg.exe", "/setactive", target])
        if rc != 0:
            raise _cmd_error(rc, out, err, "Could not switch the power plan")
        return [{"kind": "power_plan", "guid": orig}]

    if t == "bcd":
        name = a["name"]
        rc, out, err = run(["bcdedit.exe", "/enum", "{current}"])
        existed, orig = False, None
        for line in out.splitlines():
            parts = line.strip().split(None, 1)
            if len(parts) == 2 and parts[0].lower() == name.lower():
                existed, orig = True, parts[1].strip()
        rc, out, err = run(["bcdedit.exe", "/set", "{current}", name, str(a["value"])])
        if rc != 0:
            raise _cmd_error(rc, out, err, f"bcdedit could not set {name}")
        return [{"kind": "bcd", "name": name, "existed": existed, "value": orig}]

    if t == "hibernation":
        st = reg_read("HKLM", r"SYSTEM\CurrentControlSet\Control\Power", "HibernateEnabled")
        enabled = bool(st["existed"] and st["value"])
        rc, out, err = run(["powercfg.exe", "/h", "off"])
        if rc != 0:
            raise _cmd_error(rc, out, err, "Could not disable hibernation")
        return [{"kind": "hibernation", "enabled": enabled}]

    if t == "mtu":
        ok, data = run_ps_json(
            "$out=@(); foreach($i in Get-NetIPInterface -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {$_.ConnectionState -eq 'Connected'}){"
            " $out += [pscustomobject]@{ ifIndex=$i.ifIndex; alias=$i.InterfaceAlias; mtu=[int]$i.NlMtuBytes } };"
            " ConvertTo-Json -InputObject @($out) -Depth 4 -Compress")
        if not ok:
            raise ActionError(data)
        ifaces = _as_list(data)
        if not ifaces:
            raise ActionError("No connected network interfaces were found")
        items, errors = [], []
        for i in ifaces:
            rc, out, err = run_ps("Set-NetIPInterface -InterfaceIndex %d -NlMtuBytes %d -ErrorAction Stop" % (i["ifIndex"], int(a["value"])))
            if rc == 0:
                items.append({"ifIndex": i["ifIndex"], "alias": i["alias"], "mtu": i["mtu"]})
            else:
                errors.append(f"{i['alias']}: {(err or out)[:160]}")
        if not items:
            raise ActionError("MTU could not be changed: " + "; ".join(errors))
        return [{"kind": "mtu", "items": items}]

    if t == "adapter_prop":
        cfg = {"patterns": a["patterns"], "target": a["target"]}
        script = r"""
$ErrorActionPreference='SilentlyContinue'
__DATA__
$ad = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.HardwareInterface })
if ($ad.Count -eq 0) { $ad = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' }) }
if ($ad.Count -eq 0) { $ad = @(Get-NetAdapter) }
$changes = @()
foreach ($a in $ad) {
  $props = @(Get-NetAdapterAdvancedProperty -Name $a.Name | Where-Object {
      $dn = [string]$_.DisplayName; $kw = [string]$_.RegistryKeyword; $hit = $false
      foreach ($p in $data.patterns) { if ($dn -like $p -or $kw -like $p) { $hit = $true } }
      $hit })
  foreach ($p in $props) {
    $valid = @($p.ValidRegistryValues); $vdisp = @($p.ValidDisplayValues)
    if ($valid.Count -eq 0) { continue }
    $cur = @($p.RegistryValue | ForEach-Object { [string]$_ })
    $new = $null
    if ($data.target -eq 'disabled') {
      for ($i=0; $i -lt $vdisp.Count -and $i -lt $valid.Count; $i++) { if ([string]$vdisp[$i] -match '(?i)disab') { $new = [string]$valid[$i]; break } }
    } elseif ($data.target -eq 'lowest') {
      for ($i=0; $i -lt $vdisp.Count -and $i -lt $valid.Count; $i++) { if ([string]$vdisp[$i] -match '(?i)lowest|low') { $new = [string]$valid[$i]; break } }
    } elseif ($data.target -eq 'max') {
      $best = -1
      foreach ($v in $valid) { $n = 0; if ([int]::TryParse([string]$v, [ref]$n)) { if ($n -gt $best) { $best = $n; $new = [string]$v } } }
    }
    if ($null -eq $new) { continue }
    if ($cur.Count -gt 0 -and $cur[0] -eq $new) { continue }
    $changes += [pscustomobject]@{ adapter=$a.Name; keyword=[string]$p.RegistryKeyword; display=[string]$p.DisplayName; old=@($cur); new=@($new) }
  }
}
$done = @(); $errors = @()
foreach ($c in $changes) {
  try {
    Set-NetAdapterAdvancedProperty -Name $c.adapter -RegistryKeyword $c.keyword -RegistryValue $c.new -NoRestart -ErrorAction Stop
    $done += $c
  } catch { $errors += ("{0}/{1}: {2}" -f $c.adapter, $c.keyword, $_.Exception.Message) }
}
ConvertTo-Json -InputObject @{ changes=@($done); errors=@($errors) } -Depth 5 -Compress
""".replace("__DATA__", _ps_data_loader(cfg))
        ok, res = run_ps_json(script)
        if not ok:
            raise ActionError(str(res))
        changes = _as_list((res or {}).get("changes"))
        errors = _as_list((res or {}).get("errors"))
        if not changes:
            detail = "; ".join(errors)[:300] if errors else "No matching property was found on your network adapter"
            raise ActionError(detail)
        for e in errors:
            store.log("warn", "engine", f"Adapter property partially applied: {e}")
        return [{"kind": "adapter_prop", "changes": changes}]

    if t == "msi":
        classes = ",".join("'%s'" % c for c in a["classes"])
        script = ("$ids=@(Get-PnpDevice -PresentOnly | Where-Object { $_.Class -in @(%s) -and $_.InstanceId } | Select-Object -ExpandProperty InstanceId); "
                  "ConvertTo-Json -InputObject @($ids) -Compress") % classes
        ok, data = run_ps_json(script)
        if not ok:
            raise ActionError(data)
        ids = _as_list(data)
        items = []
        for iid in ids:
            if not iid:
                continue
            # Only PCI / USB / HID enumerated devices have this registry layout.
            if not re.match(r"^(PCI|USB|HID|ACPI)\\", iid, re.I):
                continue
            path = r"SYSTEM\CurrentControlSet\Enum" + "\\" + iid + r"\Device Parameters\Interrupt Management\MessageSignaledInterruptProperties"
            item = reg_backup_item("HKLM", path, "MSISupported")
            try:
                reg_write("HKLM", path, "MSISupported", 1, "dword")
                items.append(item)
            except OSError as e:
                store.log("warn", "engine", f"MSI mode skipped for {iid}: {e}")
        if not items:
            raise ActionError("No compatible PCI/USB devices were found for MSI mode")
        return items

    if t == "pagefile":
        ok, data = run_ps_json(
            "$cs=Get-CimInstance Win32_ComputerSystem;"
            "$pf=@(Get-CimInstance Win32_PageFileSetting | ForEach-Object { [pscustomobject]@{ Name=[string]$_.Name; InitialSize=[int]$_.InitialSize; MaximumSize=[int]$_.MaximumSize } });"
            "ConvertTo-Json -InputObject @{ auto=[bool]$cs.AutomaticManagedPagefile; settings=@($pf) } -Depth 4 -Compress")
        if not ok:
            raise ActionError(data)
        backup = {"kind": "pagefile", "auto": bool(data.get("auto")), "settings": _as_list(data.get("settings"))}
        script = r"""
$ErrorActionPreference='Stop'
$cs = Get-CimInstance Win32_ComputerSystem
Set-CimInstance -InputObject $cs -Property @{ AutomaticManagedPagefile = $false } | Out-Null
Get-CimInstance Win32_PageFileSetting | Remove-CimInstance | Out-Null
'OK'
"""
        rc, out, err = run_ps(script)
        if rc != 0 or "OK" not in out:
            raise _cmd_error(rc, out, err, "Could not disable the page file")
        return [backup]

    if t == "dns":
        script = r"""
$ErrorActionPreference='SilentlyContinue'
$up = @(Get-NetAdapter | Where-Object { $_.Status -eq 'Up' })
$withGw = @()
foreach ($a in $up) { $c = Get-NetIPConfiguration -InterfaceIndex $a.InterfaceIndex; if ($c -and $c.IPv4DefaultGateway) { $withGw += $a } }
if ($withGw.Count -gt 0) { $up = $withGw }
$out = @()
foreach ($a in $up) {
  $dns = @(Get-DnsClientServerAddress -InterfaceIndex $a.InterfaceIndex -AddressFamily IPv4 | Select-Object -ExpandProperty ServerAddresses)
  $out += [pscustomobject]@{ index=[int]$a.InterfaceIndex; alias=[string]$a.Name; servers=@($dns) }
}
ConvertTo-Json -InputObject @($out) -Depth 4 -Compress
"""
        ok, data = run_ps_json(script)
        if not ok:
            raise ActionError(str(data))
        ifaces = _as_list(data)
        if not ifaces:
            raise ActionError("No active network adapter was found")
        server_list = "@(" + ",".join("'%s'" % s for s in a["servers"]) + ")"
        items, errors = [], []
        for i in ifaces:
            rc, out, err = run_ps("Set-DnsClientServerAddress -InterfaceIndex %d -ServerAddresses %s -ErrorAction Stop" % (int(i["index"]), server_list))
            if rc == 0:
                items.append({"index": int(i["index"]), "alias": i["alias"], "servers": _as_list(i.get("servers"))})
            else:
                errors.append(f"{i['alias']}: {(err or out)[:160]}")
        if not items:
            raise ActionError("DNS could not be changed: " + "; ".join(errors))
        flush_dns()
        return [{"kind": "dns", "items": items, "errors": errors}]

    if t == "dns_doh":
        items = []
        regp = r"SYSTEM\CurrentControlSet\Services\Dnscache\Parameters"
        items.append(reg_backup_item("HKLM", regp, "EnableAutoDoh"))
        reg_write("HKLM", regp, "EnableAutoDoh", 2, "dword")
        added = []
        for server, template in DOH_SERVERS:
            rc, out, err = run(["netsh.exe", "dns", "add", "encryption", f"server={server}", f"dohtemplate={template}",
                                "autoupgrade=yes", "udpfallback=no"])
            if rc == 0 or "already" in (out + err).lower() or "exists" in (out + err).lower():
                added.append(server)
            elif not added and server == DOH_SERVERS[0][0]:
                # registry value was written; report netsh failure
                raise _cmd_error(rc, out, err, "Could not register DNS-over-HTTPS resolvers")
        items.append({"kind": "doh", "servers": added})
        return items

    if t == "qos_policy":
        name = "Gintoki Game UDP"
        ok, res = run_ps_json(
            "$e=@(Get-NetQosPolicy -Name '%s' -ErrorAction SilentlyContinue); if($e.Count -gt 0){'true'}else{'false'}" % name)
        existed = str(res).strip().lower() == "true"
        if not existed:
            rc, out, err = run_ps(
                "New-NetQosPolicy -Name '%s' -IPProtocolMatchCondition UDP -DSCPAction 46 -NetworkProfile All -ErrorAction Stop | Out-Null; 'OK'" % name)
            if rc != 0 or "OK" not in out:
                raise _cmd_error(rc, out, err, "Could not create the QoS policy")
        return [{"kind": "qos", "name": name, "existed": existed}]

    if t == "fw_telemetry":
        ips = set()
        for h in TELEMETRY_HOSTS:
            try:
                for info in socket.getaddrinfo(h, 443, proto=socket.IPPROTO_TCP):
                    ips.add(info[4][0])
            except OSError:
                pass
        ips = sorted(ip for ip in ips if ":" not in ip)
        if not ips:
            raise ActionError("Telemetry hostnames could not be resolved (no internet?)")
        names, errors = [], []
        for n, ip in enumerate(ips, 1):
            rname = f"Gintoki Telemetry Block #{n}"
            rc, out, err = run_ps(
                "New-NetFirewallRule -DisplayName '%s' -Direction Outbound -Action Block -RemoteAddress '%s' -Profile Any -ErrorAction Stop | Out-Null; 'OK'" % (rname, ip))
            if rc == 0 and "OK" in out:
                names.append(rname)
            else:
                errors.append((err or out)[:120])
        if not names:
            raise ActionError("Firewall rules could not be created: " + "; ".join(errors)[:300])
        return [{"kind": "fw", "names": names}]

    if t == "usb_pm":
        parent = r"SYSTEM\CurrentControlSet\Enum\USB"
        items = []
        for vid in reg_subkeys("HKLM", parent):
            if not vid.upper().startswith("VID_"):
                continue
            for inst in reg_subkeys("HKLM", parent + "\\" + vid):
                dev = parent + "\\" + vid + "\\" + inst + r"\Device Parameters"
                for name, val in a["values"].items():
                    items.append(reg_backup_item("HKLM", dev, name))
                    try:
                        reg_write("HKLM", dev, name, val, "dword")
                    except OSError as e:
                        store.log("warn", "engine", f"USB power value skipped ({vid}): {e}")
        if not items:
            raise ActionError("No USB devices were found in the registry")
        return items

    if t == "xhci_pm":
        parent = r"SYSTEM\CurrentControlSet\Enum\PCI"
        items = []
        for vid in reg_subkeys("HKLM", parent):
            for inst in reg_subkeys("HKLM", parent + "\\" + vid):
                dev_key = parent + "\\" + vid + "\\" + inst
                cls = reg_read("HKLM", dev_key, "Class")
                if not cls.get("existed") or str(cls.get("value", "")).upper() != "USB":
                    continue
                dev = dev_key + r"\Device Parameters"
                for name, val in a["values"].items():
                    items.append(reg_backup_item("HKLM", dev, name))
                    try:
                        reg_write("HKLM", dev, name, val, "dword")
                    except OSError as e:
                        store.log("warn", "engine", f"xHCI value skipped: {e}")
        if not items:
            raise ActionError("No USB xHCI host controllers were found")
        return items

    if t == "cmd":
        cmd = a["cmd"]
        rc, out, err = run(cmd, timeout=a.get("timeout", 60))
        if rc != 0:
            raise _cmd_error(rc, out, err, "Command failed")
        return []

    if t == "noop":
        return []

    raise ActionError(f"Unknown action type: {t}")


def _powercfg_query(guid, sub, setting):
    rc, out, err = run(["powercfg.exe", "/q", guid, sub, setting])
    if rc != 0:
        return None, None
    ma = re.search(r"Current AC Power Setting Index:\s*0x([0-9a-fA-F]+)", out)
    md = re.search(r"Current DC Power Setting Index:\s*0x([0-9a-fA-F]+)", out)
    if not ma and not md:
        return None, None
    return (int(ma.group(1), 16) if ma else None), (int(md.group(1), 16) if md else None)


def _powercfg_set(guid, sub, setting, mode, value):
    flag = "/setacvalueindex" if mode == "ac" else "/setdcvalueindex"
    rc, out, err = run(["powercfg.exe", flag, guid, sub, setting, str(int(value))])
    return rc == 0


# ───────────────────────── revert handlers ─────────────────────────

def _revert_item(item):
    k = item.get("kind")
    if k == "reg":
        reg_restore_item(item)
        return
    if k == "svc":
        name = item["name"]
        orig = int(item["start"])
        run(["sc.exe", "config", name, "start=", SVC_START_ARG.get(orig, "demand")])
        if item.get("running"):
            run(["sc.exe", "start", name], timeout=25)
        return
    if k == "fsutil":
        run(["fsutil.exe", "behavior", "set", item["key"], str(item["value"])])
        return
    if k == "netsh":
        run(["netsh.exe", "int", item.get("space", "tcp"), "set", "global", f"{item['key']}={item['value']}"])
        return
    if k == "powercfg":
        rc, out, err = run(["powercfg.exe", "/getactivescheme"])
        m = re.search(r"([0-9a-fA-F]{8}-[0-9a-fA-F-]{27,})", out)
        guid = m.group(1) if m else None
        ac = item.get("ac") if item.get("ac") is not None else item.get("default_ac")
        dc = item.get("dc") if item.get("dc") is not None else item.get("default_dc")
        if guid:
            if ac is not None:
                _powercfg_set(guid, item["sub"], item["setting"], "ac", ac)
            if dc is not None:
                _powercfg_set(guid, item["sub"], item["setting"], "dc", dc)
            run(["powercfg.exe", "/setactive", guid])
        return
    if k == "power_plan":
        run(["powercfg.exe", "/setactive", item["guid"]])
        return
    if k == "bcd":
        name = item["name"]
        if item.get("existed") and item.get("value") is not None:
            run(["bcdedit.exe", "/set", "{current}", name, str(item["value"])])
        else:
            run(["bcdedit.exe", "/deletevalue", "{current}", name])
        return
    if k == "hibernation":
        if item.get("enabled"):
            run(["powercfg.exe", "/h", "on"])
        return
    if k == "mtu":
        for i in item.get("items", []):
            run_ps("Set-NetIPInterface -InterfaceIndex %d -NlMtuBytes %d -ErrorAction SilentlyContinue" % (int(i["ifIndex"]), int(i["mtu"])))
        return
    if k == "adapter_prop":
        for c in item.get("changes", []):
            old = ",".join("'%s'" % str(v).replace("'", "''") for v in _as_list(c.get("old")))
            if not old:
                continue
            run_ps("Set-NetAdapterAdvancedProperty -Name '%s' -RegistryKeyword '%s' -RegistryValue @(%s) -NoRestart -ErrorAction SilentlyContinue"
                   % (str(c["adapter"]).replace("'", "''"), str(c["keyword"]).replace("'", "''"), old))
        return
    if k == "pagefile":
        script = r"""
$ErrorActionPreference='Stop'
__DATA__
if ($data.auto) {
  try { Get-CimInstance Win32_PageFileSetting | Remove-CimInstance -ErrorAction SilentlyContinue | Out-Null } catch {}
  $cs = Get-CimInstance Win32_ComputerSystem
  Set-CimInstance -InputObject $cs -Property @{ AutomaticManagedPagefile = $true } | Out-Null
} else {
  Get-CimInstance Win32_PageFileSetting | Remove-CimInstance -ErrorAction SilentlyContinue | Out-Null
  foreach ($s in $data.settings) {
    New-CimInstance -ClassName Win32_PageFileSetting -Property @{ Name=[string]$s.Name; InitialSize=[int]$s.InitialSize; MaximumSize=[int]$s.MaximumSize } | Out-Null
  }
}
'OK'
""".replace("__DATA__", _ps_data_loader({"auto": item.get("auto"), "settings": _as_list(item.get("settings"))}))
        run_ps(script)
        return
    if k == "dns":
        for i in item.get("items", []):
            servers = _as_list(i.get("servers"))
            if not servers:
                run_ps("Set-DnsClientServerAddress -InterfaceIndex %d -ResetServerAddresses -ErrorAction SilentlyContinue" % int(i["index"]))
            else:
                sl = "@(" + ",".join("'%s'" % s for s in servers) + ")"
                run_ps("Set-DnsClientServerAddress -InterfaceIndex %d -ServerAddresses %s -ErrorAction SilentlyContinue" % (int(i["index"]), sl))
        flush_dns()
        return
    if k == "doh":
        for s in item.get("servers", []):
            run(["netsh.exe", "dns", "delete", "encryption", f"server={s}"])
        return
    if k == "qos":
        if not item.get("existed"):
            run_ps("Remove-NetQosPolicy -Name '%s' -Confirm:$false -ErrorAction SilentlyContinue" % item["name"])
        return
    if k == "fw":
        for n in item.get("names", []):
            run_ps("Remove-NetFirewallRule -DisplayName '%s' -ErrorAction SilentlyContinue" % n.replace("'", "''"))
        return
    raise ActionError(f"Unknown backup kind: {k}")


def _revert_items(items):
    errors = []
    for it in reversed(items or []):
        try:
            _revert_item(it)
        except Exception as e:  # noqa: BLE001
            errors.append(str(e))
    return errors


# ───────────────────────── public API ─────────────────────────

def apply_tweak(app, tw):
    """Apply a tweak. Returns dict(ok, message, warnings)."""
    tid = tw["id"]
    existing = store.get_backup(app, tid)
    if existing and existing.get("applied"):
        return {"ok": True, "message": "Already applied"}
    if tw.get("admin") and not is_admin():
        return {"ok": False, "message": "Administrator rights are required for this tweak"}
    if tw.get("always_on"):
        return {"ok": True, "message": "Always on — restore points are requested automatically"}

    items, warnings = [], []
    try:
        if tw.get("oneshot"):
            cmd = tw["oneshot"]
            if cmd and cmd[0].lower() == "ipconfig" and "/flushdns" in [c.lower() for c in cmd[1:]]:
                # ipconfig /flushdns needs elevation on newer builds; Clear-DnsClientCache works for everyone.
                ok, msg = flush_dns()
                if not ok:
                    raise ActionError(msg or "Could not flush the DNS cache")
            else:
                rc, out, err = run(cmd, timeout=60)
                if rc != 0:
                    raise _cmd_error(rc, out, err, "Command failed")
            store.log("ok", app, f"Ran: {tw['name']}")
            return {"ok": True, "message": "Done", "oneshot": True}
        for a in tw.get("actions", []):
            try:
                got = _apply_one(a) or []
                items.extend(got)
                for g in got:
                    if g.get("kind") == "dns" and g.get("errors"):
                        warnings.extend(g["errors"])
            except Exception:
                _revert_items(items)
                raise
    except ActionError as e:
        store.log("error", app, f"{tw['name']}: {e}")
        return {"ok": False, "message": str(e)}
    except Exception as e:  # noqa: BLE001
        store.log("error", app, f"{tw['name']}: {e}")
        return {"ok": False, "message": f"Unexpected error: {e}"}

    store.set_backup(app, tid, {"applied": True, "ts": time.time(), "items": items, "name": tw["name"]})
    store.log("ok", app, f"Applied: {tw['name']}")
    msg = "Applied"
    if tw.get("reboot"):
        msg += " — restart to finish"
    return {"ok": True, "message": msg, "warnings": warnings}


def revert_tweak(app, tw):
    tid = tw["id"]
    b = store.get_backup(app, tid)
    if not b or not b.get("applied"):
        return {"ok": True, "message": "Not applied"}
    if tw.get("admin") and not is_admin():
        return {"ok": False, "message": "Administrator rights are required to undo this tweak"}
    errs = _revert_items(b.get("items", []))
    store.del_backup(app, tid)
    store.log("info", app, f"Reverted: {tw['name']}")
    msg = "Restored to original value"
    if errs:
        msg += f" (with {len(errs)} warning{'s' if len(errs) != 1 else ''})"
    return {"ok": True, "message": msg, "warnings": errs}


def restore_app(app, tweaks):
    """Revert every applied tweak for an app (newest first). Returns summary."""
    applied = [(tid, b) for tid, b in store.all_backups(app).items() if b.get("applied")]
    by_id = {t["id"]: t for t in tweaks}
    applied.sort(key=lambda x: x[1].get("ts", 0), reverse=True)
    done, failed = 0, []
    for full_tid, b in applied:
        tid = full_tid.split(":", 1)[1]
        tw = by_id.get(tid)
        if tw is None:
            continue
        res = revert_tweak(app, tw)
        if res["ok"]:
            done += 1
        else:
            failed.append(f"{tw['name']}: {res['message']}")
    return {"ok": len(failed) == 0, "reverted": done, "failed": failed}
