"""Catalogue of all Gintoki Tweaks apps: metadata + real actions for every tweak."""
import json
import os

from .. import paths

DATA = paths.CATALOG_DATA


def _load(name):
    with open(os.path.join(DATA, name), "r", encoding="utf-8") as f:
        return json.load(f)


# ── helpers ────────────────────────────────────────────────────────────────
def reg(hive, path, name, value, typ="dword"):
    return {"t": "reg", "hive": hive, "path": path, "name": name, "value": value, "type": typ}


def cu(path, name, value, typ="sz"):
    return reg("HKCU", path, name, value, typ)


def lm(path, name, value, typ="dword"):
    return reg("HKLM", path, name, value, typ)


def reg_enum(parent, name, value, typ="dword", prefix="{"):
    return {"t": "reg_enum", "hive": "HKLM", "parent": parent, "prefix": prefix, "name": name, "value": value, "type": typ}


def svc(name, start=4):
    return {"t": "svc", "name": name, "start": start}


def ng(key, value, default, space="tcp"):
    return {"t": "netsh_global", "space": space, "key": key, "value": value, "default": default}


def pc(sub, setting, ac, dc, da=None, dd=None):
    return {"t": "powercfg", "sub": sub, "setting": setting, "ac": ac, "dc": dc,
            "default_ac": ac if da is None else da, "default_dc": dc if dd is None else dd}


POW_SUB = "54533251-82be-4824-96c1-47b60b740d00"
USB_SUB = "2a737441-1930-4402-8d77-b2bebba308a3"
USB_SS = "48e6b7a6-50f5-4782-a5d4-53bb8f07e226"
USB_LPM3 = "d4e98f31-5ffe-4ce1-bece-2c96f4a9d8e4"
SLEEP_SUB = "238c9fa8-0aad-41ed-83f4-97be242c8f20"
WIFI_SUB = "19cbb8fa-5279-450e-9fac-8a3d5fedd0c1"
WIFI_PS = "12bbebe6-58d6-4636-95bb-3217ef867c1a"
PCIE_SUB = "501a4d13-42af-4429-9fd1-a8218c268e20"
PCIE_ASPM = "ee12f906-d277-404b-b6da-e5fa1a576df5"
DISK_SUB = "0012ee47-9041-4b5d-9b77-535fba8b1442"
DISK_IDLE = "6738e2c4-e8a5-4a42-b16a-e040e769756e"
BTN_SUB = "4f971e89-eebd-4455-a8de-9e59040e7347"
LID_ACTION = "5ca83367-6e45-459f-a27b-476b1d01c936"
VIDEO_SUB = "7516b95f-f776-4464-8c53-06167f40cc99"
ADAPT_BRIGHT = "fbd9aa66-9553-4097-ba44-ed6e9d65eab8"

MOUSE = r"Control Panel\Mouse"
KEYBOARD = r"Control Panel\Keyboard"
KBD_CLASS = r"SYSTEM\CurrentControlSet\Control\Keyboard Layout"
MM_PROFILE = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile"
DNSCACHE = r"SYSTEM\CurrentControlSet\Services\Dnscache\Parameters"
TCPIP = r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters"
TCPIP_IF = r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces"
WCM = r"SOFTWARE\Microsoft\WcmSvc\wifinetworkmanager\config"

SCANMAP_DISABLE_WIN = "AAECAwAAAAAAAAAAAQAAAAAAAFsaAAAAAAAA"   # 00.. 01 00 00 00 00 00 5B E0 00 00 00 00
SCANMAP_CAPS_TO_CTRL = "AAECAwAAAAAAAAAAAgAAAB0AOgAdAB3AAAAAAAA"  # 02 entries: Caps->Ctrl, Ctrl->Ctrl
# compute base64 precisely below (avoid typos)


def _b64(b):
    import base64
    return base64.b64encode(bytes(b)).decode("ascii")


SCANMAP_DISABLE_WIN = _b64([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0x5B, 0xE0, 0, 0, 0, 0])
SCANMAP_CAPS_TO_CTRL = _b64([0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0x1D, 0x00, 0x3A, 0x00, 0x1D, 0x00, 0x1D, 0xE0, 0, 0, 0, 0])


# ── KBM Tweaks — actions by tweak id ───────────────────────────────────────
KBM_ACTIONS = {
    # Mouse
    "m-accel": [cu(MOUSE, "MouseSpeed", "0"), cu(MOUSE, "MouseThreshold1", "0"), cu(MOUSE, "MouseThreshold2", "0")],
    "m-precision": [cu(MOUSE, "MouseSpeed", "0"), cu(MOUSE, "MouseThreshold1", "0"), cu(MOUSE, "MouseThreshold2", "0"),
                    cu(MOUSE, "MouseSensitivity", "10")],
    "m-trails": [cu(MOUSE, "MouseTrails", "0")],
    "m-sonar": [cu(MOUSE, "MouseSonar", "0")],
    "m-clicklock": [cu(MOUSE, "ClickLock", "0")],
    "m-raw": [cu(MOUSE, "MouseSpeed", "0"), cu(MOUSE, "MouseThreshold1", "0"), cu(MOUSE, "MouseThreshold2", "0"),
              cu(MOUSE, "MouseSensitivity", "10")],
    "m-snap": [cu(MOUSE, "SnapToDefaultButton", "0")],
    "m-suspend": [pc(USB_SUB, USB_SS, 0, 0, 1, 1)],
    "m-1000hz": [lm(r"SYSTEM\CurrentControlSet\Services\i8042prt\Parameters", "SampleRate", 1000)],
    "m-shadow": [cu(r"Control Panel\Cursors", "CursorShadow", "0")],
    "m-dblclick": [cu(MOUSE, "DoubleClickSpeed", "300")],
    "m-buffer": [lm(r"SYSTEM\CurrentControlSet\Services\mouclass\Parameters", "MouseDataQueueSize", 20)],
    # Keyboard
    "k-sticky": [cu(r"Control Panel\Accessibility\StickyKeys", "Flags", "506")],
    "k-filter": [cu(r"Control Panel\Accessibility\Keyboard Response", "Flags", "122")],
    "k-toggle": [cu(r"Control Panel\Accessibility\ToggleKeys", "Flags", "58")],
    "k-repeat-delay": [cu(KEYBOARD, "KeyboardDelay", "0")],
    "k-repeat-rate": [cu(KEYBOARD, "KeyboardSpeed", "31")],
    "k-raw": [cu(KEYBOARD, "KeyboardDelay", "0"), cu(KEYBOARD, "KeyboardSpeed", "31")],
    "k-suspend": [pc(USB_SUB, USB_SS, 0, 0, 1, 1)],
    "k-access": [cu(r"Control Panel\Accessibility\StickyKeys", "Flags", "506"),
                 cu(r"Control Panel\Accessibility\Keyboard Response", "Flags", "122"),
                 cu(r"Control Panel\Accessibility\ToggleKeys", "Flags", "58"),
                 cu(r"Control Panel\Accessibility\MouseKeys", "Flags", "58")],
    "k-winkey": [lm(KBD_CLASS, "Scancode Map", SCANMAP_DISABLE_WIN, "binary")],
    "k-buffer": [lm(r"SYSTEM\CurrentControlSet\Services\kbdclass\Parameters", "KeyboardDataQueueSize", 20)],
    "k-numlock": [cu(KEYBOARD, "InitialKeyboardIndicators", "0")],
    "k-caps": [lm(KBD_CLASS, "Scancode Map", SCANMAP_CAPS_TO_CTRL, "binary")],
    # Delay
    "d-gamebar": [cu(r"Software\Microsoft\GameBar", "UseNexusForGameBarEnabled", 0, "dword"),
                  cu(r"Software\Microsoft\GameBar", "ShowStartupPanel", 0, "dword"),
                  cu(r"System\GameConfigStore", "GameDVR_Enabled", 0, "dword"),
                  lm(r"SOFTWARE\Policies\Microsoft\Windows\GameDVR", "AllowGameDVR", 0)],
    "d-fso": [cu(r"System\GameConfigStore", "GameDVR_FSEBehaviorMode", 2, "dword"),
              cu(r"System\GameConfigStore", "GameDVR_HonorUserFSEBehaviorMode", 1, "dword"),
              cu(r"System\GameConfigStore", "GameDVR_FSEBehavior", 2, "dword")],
    "d-tick": [{"t": "bcd", "name": "disabledynamictick", "value": "yes"}],
    "d-mmcss": [lm(MM_PROFILE, "NetworkThrottlingIndex", 0xFFFFFFFF),
                lm(MM_PROFILE, "SystemResponsiveness", 0),
                lm(MM_PROFILE + r"\Tasks\Games", "GPU Priority", 8),
                lm(MM_PROFILE + r"\Tasks\Games", "Priority", 6),
                lm(MM_PROFILE + r"\Tasks\Games", "Scheduling Category", "High", "sz"),
                lm(MM_PROFILE + r"\Tasks\Games", "SFIO Priority", "High", "sz")],
    "d-timer": [lm(r"SYSTEM\CurrentControlSet\Control\Session Manager\kernel", "GlobalTimerResolutionRequests", 1)],
    "d-hags": [lm(r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers", "HwSchMode", 2)],
    "d-throttle": [lm(r"SYSTEM\CurrentControlSet\Control\Power\PowerThrottling", "PowerThrottlingOff", 1)],
    "d-hpet": [{"t": "bcd", "name": "useplatformclock", "value": "no"}],
    "d-dpc": [lm(r"SYSTEM\CurrentControlSet\Control\Session Manager\kernel", "DpcWatchdogProfileOffset", 6000)],
    "d-msi": [{"t": "msi", "classes": ["USB", "HIDClass", "Keyboard", "Mouse"]}],
    # USB
    "u-lpm-tol": [pc(USB_SUB, USB_SS, 0, 0, 1, 1)],
    "u-power": [{"t": "power_plan", "plan": "high"}],
    "u-lpm": [pc(USB_SUB, USB_LPM3, 0, 0, 1, 1)],
    "u-autosuspend": [{"t": "usb_pm", "values": {"SelectiveSuspendEnabled": 0, "EnhancedPowerManagementEnabled": 0}}],
    "u-rawbuf": [lm(r"SYSTEM\CurrentControlSet\Services\mouclass\Parameters", "MouseDataQueueSize", 20),
                 lm(r"SYSTEM\CurrentControlSet\Services\kbdclass\Parameters", "KeyboardDataQueueSize", 20)],
    "u-idle": [{"t": "usb_pm", "values": {"EnhancedPowerManagementEnabled": 0}}],
    "u-hid-start": [{"t": "usb_pm", "values": {"SelectiveSuspendEnabled": 0}}],
    "u-xhci": [{"t": "xhci_pm", "values": {"SelectiveSuspendEnabled": 0, "EnhancedPowerManagementEnabled": 0}}],
    "u-irq": [lm(r"SYSTEM\CurrentControlSet\Control\PriorityControl", "Win32PrioritySeparation", 38)],
}

KBM_REBOOT = {"k-winkey", "k-caps", "d-tick", "d-hags", "d-hpet", "d-msi"}

# ── Network Optimizer — actions by tweak id ────────────────────────────────
NET_ACTIONS = {
    # DNS
    "dns-cloudflare": [{"t": "dns", "servers": ["1.1.1.1", "1.0.0.1"]}],
    "dns-google": [{"t": "dns", "servers": ["8.8.8.8", "8.8.4.4"]}],
    "dns-quad9": [{"t": "dns", "servers": ["9.9.9.9", "149.112.112.112"]}],
    "dns-flush": [],
    "dns-increase-cache-size": [lm(DNSCACHE, "CacheHashTableSize", 512), lm(DNSCACHE, "CacheHashTableBucketSize", 1)],
    "dns-negative-cache-zero": [lm(DNSCACHE, "MaxNegativeCacheTtl", 0)],
    "dns-disable-mdns": [lm(DNSCACHE, "EnableMDNS", 0)],
    "dns-enable-doh": [{"t": "dns_doh"}],
    # TCP/IP
    "tcp-disable-timestamps": [ng("timestamps", "disabled", "allowed")],
    "tcp-nagle": [reg_enum(TCPIP_IF, "TcpAckFrequency", 1), reg_enum(TCPIP_IF, "TCPNoDelay", 1),
                  reg_enum(TCPIP_IF, "TcpDelAckTicks", 0)],
    "tcp-window-size": [ng("autotuninglevel", "disabled", "normal"), lm(TCPIP, "Tcp1323Opts", 3)],
    "tcp-fin-wait": [lm(TCPIP, "TcpTimedWaitDelay", 30)],
    "tcp-syn-retransmissions": [ng("maxsynretransmissions", "2", "4")],
    "tcp-disable-ecn": [ng("ecncapability", "disabled", "disabled")],
    # Latency
    "lat-disable-throttling": [lm(MM_PROFILE, "NetworkThrottlingIndex", 0xFFFFFFFF)],
    "lat-system-responsiveness": [lm(MM_PROFILE, "SystemResponsiveness", 0)],
    "lat-disable-interrupt-moderation": [{"t": "adapter_prop", "patterns": ["*Interrupt Moderation*"], "target": "disabled"}],
    "lat-disable-flow-control": [{"t": "adapter_prop", "patterns": ["*Flow Control*"], "target": "disabled"}],
    "lat-set-ttl-64": [lm(TCPIP, "DefaultTTL", 64)],
    "lat-nic-power-plan-max": [{"t": "power_plan", "plan": "high"}, pc(WIFI_SUB, WIFI_PS, 0, 0, 1, 1),
                               {"t": "reg_adapters", "name": "PnPCapabilities", "value": 24, "type": "dword"}],
    "lat-qos-game-priority": [{"t": "qos_policy"}],
    "lat-disable-packet-coalescing": [{"t": "adapter_prop", "patterns": ["*Packet Coalescing*"], "target": "disabled"}],
    "lat-qos-bandwidth": [lm(r"SOFTWARE\Policies\Microsoft\Windows\Psched", "NonBestEffortLimit", 0)],
    # WiFi
    "wifi-max-performance": [pc(WIFI_SUB, WIFI_PS, 0, 0, 1, 1)],
    "wifi-disable-wifi-sense": [lm(WCM, "AutoConnectAllowedOEM", 0), lm(WCM, "WiFiSenseCredShared", 0),
                                lm(WCM, "WiFiSenseOpen", 0)],
    "wifi-disable-hotspot": [lm(WCM, "EnableHotspot2", 0)],
    "wifi-roaming-lowest": [{"t": "adapter_prop", "patterns": ["*Roaming Aggressiveness*"], "target": "lowest"}],
    # Firewall
    "fw-block-wu-bandwidth": [lm(r"SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization", "DODownloadMode", 0),
                              lm(r"SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization", "DOPercentageMaxBackgroundBandwidth", 10),
                              lm(r"SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization", "DOPercentageMaxForegroundBandwidth", 20)],
    "fw-block-telemetry-bandwidth": [{"t": "fw_telemetry"}],
    # Advanced
    "adv-disable-lso-registry": [{"t": "adapter_prop", "patterns": ["*Large Send Offload*"], "target": "disabled"}],
    "adv-disable-rss-registry": [lm(TCPIP, "EnableRSS", 0), ng("rss", "disabled", "enabled")],
    "adv-disable-tcp-autotuning-registry": [ng("autotuninglevel", "disabled", "normal"), lm(TCPIP, "Tcp1323Opts", 0)],
    # Stability
    "stab-auto-restore-point": [],
}

NET_ONESHOT = {"dns-flush": ["ipconfig", "/flushdns"]}
NET_ALWAYS = {"stab-auto-restore-point"}
NET_REBOOT = {"tcp-nagle", "tcp-fin-wait", "adv-disable-rss-registry", "adv-disable-tcp-autotuning-registry"}
NET_RISK_OVERRIDE = {}  # keep site metadata

ADMIN_TYPES = {"svc", "fsutil", "netsh_global", "powercfg", "power_plan", "bcd", "hibernation", "mtu",
               "adapter_prop", "msi", "pagefile", "dns", "dns_doh", "qos_policy", "fw_telemetry", "reg_enum",
               "reg_adapters", "usb_pm", "xhci_pm"}


def derive_admin(actions):
    for a in actions:
        if a["t"] in ADMIN_TYPES:
            return True
        if a["t"] == "reg" and a["hive"] == "HKLM":
            return True
    return False


def _build_pc():
    raw = _load("pc_tweaks.json")
    out = []
    for t in raw:
        t = dict(t)
        t["admin"] = bool(t.get("admin")) or derive_admin(t.get("actions", []))
        out.append(t)
    return out


def _build_kbm():
    out = []
    for t in _load("kbm_meta.json"):
        t = dict(t)
        t["actions"] = KBM_ACTIONS[t["id"]]
        t["admin"] = derive_admin(t["actions"])
        t["rec"] = bool(t.get("rec"))
        if t["id"] in KBM_REBOOT:
            t["reboot"] = True
        out.append(t)
    return out


def _build_net():
    out = []
    for t in _load("net_meta.json"):
        t = dict(t)
        t["actions"] = NET_ACTIONS[t["id"]]
        t["admin"] = derive_admin(t["actions"])
        t["rec"] = False
        t["risks"] = t.get("risk")
        if t["id"] in NET_ONESHOT:
            t["oneshot"] = NET_ONESHOT[t["id"]]
        if t["id"] in NET_ALWAYS:
            t["always_on"] = True
        if t["id"] in NET_REBOOT:
            t["reboot"] = True
        out.append(t)
    return out


PC_CATS = [
    {"id": "performance", "nav": "Performance", "title": "Windows Performance", "desc": "Optimize core Windows components for maximum speed"},
    {"id": "gaming", "nav": "Gaming & FPS", "title": "Gaming & FPS", "desc": "Optimize your system for maximum gaming performance"},
    {"id": "network", "nav": "Network / Ping", "title": "Network / Ping", "desc": "Reduce latency and optimize network throughput"},
    {"id": "debloat", "nav": "Debloat", "title": "Debloat & Services", "desc": "Remove unnecessary services and apps consuming resources"},
    {"id": "privacy", "nav": "Privacy", "title": "Privacy & Telemetry", "desc": "Block tracking, telemetry, and data collection"},
    {"id": "power", "nav": "Power & CPU", "title": "Power & CPU", "desc": "Maximize CPU performance and power delivery"},
    {"id": "advanced", "nav": "Advanced", "title": "Advanced / Experimental", "desc": "Expert-level tweaks — use with caution"},
]

KBM_CATS = [
    {"id": "mouse", "nav": "Mouse Tweaks", "title": "Mouse Tweaks", "desc": "Reduce mouse input delay for precise, linear movement"},
    {"id": "keyboard", "nav": "Keyboard Tweaks", "title": "Keyboard Tweaks", "desc": "Remove keyboard input delays and tune repeat behaviour"},
    {"id": "delay", "nav": "Delay Tweaks", "title": "Delay Tweaks", "desc": "Remove system-level interrupt and scheduling delays"},
    {"id": "usb", "nav": "USB & Drivers", "title": "USB & Driver Optimisation", "desc": "Tune USB host controllers, HID drivers and device power"},
]

NET_CATS = [
    {"id": "dns", "nav": "DNS", "title": "DNS Optimisation", "desc": "Optimise DNS settings for faster resolution and lower latency"},
    {"id": "tcp", "nav": "TCP/IP", "title": "TCP/IP Tweaks", "desc": "Optimise the TCP/IP stack for throughput and latency"},
    {"id": "latency", "nav": "Latency", "title": "Latency Reduction", "desc": "Minimise network latency and micro-delays for gaming"},
    {"id": "wifi", "nav": "WiFi", "title": "WiFi Optimisation", "desc": "Optimise wireless adapter settings for stable, low-latency WiFi"},
    {"id": "firewall", "nav": "Firewall", "title": "Firewall & Security", "desc": "Control Windows Update and telemetry bandwidth"},
    {"id": "advanced", "nav": "Advanced", "title": "Advanced Network", "desc": "Expert-level network tweaks — use with caution"},
    {"id": "stability", "nav": "Restore Point", "title": "Restore Point", "desc": "Automatic restore points before tweaks and one-click revert"},
]

APPS = {
    "pc": {
        "id": "pc", "name": "PC Tweaks", "tagline": "122 settings. Each one rated.",
        "short": "Max FPS", "desc": "Windows settings for gaming, network, debloat, privacy, power and advanced use — every one rated by risk and switched on or off on its own.",
        "cats": PC_CATS, "tweaks": _build_pc(),
    },
    "kbm": {
        "id": "kbm", "name": "KBM Tweaks", "tagline": "Your mouse, unfiltered.",
        "short": "Lower input delay", "desc": "The Windows settings that sit between your mouse, keyboard and the game: acceleration, smoothing, trails, repeat rates and the USB and driver options behind them.",
        "cats": KBM_CATS, "tweaks": _build_kbm(),
    },
    "net": {
        "id": "net", "name": "Network Optimizer", "tagline": "The defaults, finally changed.",
        "short": "Lower ping", "desc": "DNS, TCP/IP, latency reduction, firewall and adapter options — with a real live ping graph on the dashboard.",
        "cats": NET_CATS, "tweaks": _build_net(),
    },
}


def tweak_map(app):
    return {t["id"]: t for t in APPS[app]["tweaks"]}


for _app, _spec in APPS.items():
    ids = [t["id"] for t in _spec["tweaks"]]
    assert len(ids) == len(set(ids)), f"duplicate ids in {_app}"

# Curated "recommended" set for the Network Optimizer (low-risk, reversible).
_NET_REC = {"dns-increase-cache-size", "dns-negative-cache-zero", "tcp-disable-timestamps",
            "lat-disable-throttling", "lat-system-responsiveness", "lat-set-ttl-64",
            "wifi-max-performance", "wifi-disable-wifi-sense"}
for _t in APPS["net"]["tweaks"]:
    _t["rec"] = _t["id"] in _NET_REC

_SVC_NAMES = {0: "Boot", 1: "System", 2: "Automatic", 3: "Manual", 4: "Disabled"}


def describe_actions(tw):
    """Human-readable list of exactly what a tweak writes/changes."""
    out = []
    for a in tw.get("actions", []):
        t = a["t"]
        if t == "reg":
            v = a["value"]
            if a.get("type") == "binary":
                v = "(binary data)"
            nm = a["name"] or "(Default)"
            out.append(f"{a['hive']}\\{a['path']}\\{nm} = {v}")
        elif t == "reg_enum":
            out.append(f"{a['parent']}\\<each interface>\\{a['name']} = {a['value']}")
        elif t == "reg_adapters":
            out.append(f"Every network adapter: {a['name']} = {a['value']}")
        elif t == "svc":
            out.append(f"Service {a['name']} → {_SVC_NAMES.get(a['start'], a['start'])} (stopped)")
        elif t == "fsutil":
            out.append(f"fsutil behavior set {a['key']} {a['value']}")
        elif t == "netsh_global":
            out.append(f"netsh int {a.get('space', 'tcp')} set global {a['key']}={a['value']}")
        elif t == "powercfg":
            out.append(f"Power setting {a['setting']} = {a['ac']} (AC) / {a['dc']} (DC)")
        elif t == "power_plan":
            out.append("Switch active power plan to " + ("High performance" if a["plan"] == "high" else "Ultimate Performance"))
        elif t == "bcd":
            out.append(f"bcdedit /set {{current}} {a['name']} {a['value']}")
        elif t == "hibernation":
            out.append("powercfg /h off — disables hibernation")
        elif t == "mtu":
            out.append(f"Set the active interface MTU to {a['value']}")
        elif t == "adapter_prop":
            out.append(f"Adapter property {', '.join(a['patterns'])} → {a['target']}")
        elif t == "msi":
            out.append(f"MSISupported = 1 on {'/'.join(a['classes'])} devices")
        elif t == "pagefile":
            out.append("Disable the page file (AutomaticManagedPagefile = false)")
        elif t == "dns":
            out.append(f"Set adapter DNS servers to {', '.join(a['servers'])}")
        elif t == "dns_doh":
            out.append("EnableAutoDoh = 2 and register Cloudflare, Google and Quad9 DoH resolvers")
        elif t == "qos_policy":
            out.append("QoS policy 'Gintoki Game UDP' — outbound UDP tagged DSCP 46 (EF)")
        elif t == "fw_telemetry":
            out.append("Outbound firewall rules blocking resolved Microsoft telemetry endpoints")
        elif t == "usb_pm":
            out.append("USB devices: " + ", ".join(f"{k} = {v}" for k, v in a["values"].items()))
        elif t == "xhci_pm":
            out.append("USB xHCI controllers: " + ", ".join(f"{k} = {v}" for k, v in a["values"].items()))
        elif t == "cmd":
            out.append("Run: " + " ".join(a["cmd"]))
    if tw.get("oneshot"):
        out.append("Run: " + " ".join(tw["oneshot"]))
    return out
