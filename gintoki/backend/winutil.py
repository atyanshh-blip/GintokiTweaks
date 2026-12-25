"""Low-level Windows helpers: registry, commands, PowerShell, elevation."""
import base64
import ctypes
import json
import os
import subprocess
import sys
import winreg

CREATE_NO_WINDOW = 0x08000000

HIVES = {
    "HKCU": winreg.HKEY_CURRENT_USER,
    "HKLM": winreg.HKEY_LOCAL_MACHINE,
    "HKCR": winreg.HKEY_CLASSES_ROOT,
    "HKU": winreg.HKEY_USERS,
}

TYPE_TO_REG = {
    "sz": winreg.REG_SZ,
    "expand": winreg.REG_EXPAND_SZ,
    "dword": winreg.REG_DWORD,
    "qword": winreg.REG_QWORD,
    "binary": winreg.REG_BINARY,
    "multi": winreg.REG_MULTI_SZ,
}
REG_TO_TYPE = {v: k for k, v in TYPE_TO_REG.items()}
REG_TO_TYPE[winreg.REG_DWORD_BIG_ENDIAN] = "dword"


def is_admin() -> bool:
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def elevate():
    """Re-launch the current script elevated (UAC). Returns True if launched."""
    if is_admin():
        return False
    try:
        params = " ".join('"%s"' % a if " " in a else a for a in sys.argv)
        rc = ctypes.windll.shell32.ShellExecuteW(None, "runas", sys.executable, params, None, 1)
        return int(rc) > 32
    except Exception:
        return False


# ───────────────────────── Registry ─────────────────────────

def _decode_reg_value(value, typ):
    if typ == winreg.REG_BINARY:
        return base64.b64encode(value or b"").decode("ascii")
    if typ == winreg.REG_MULTI_SZ:
        return list(value or [])
    return value


def reg_read(hive, path, name=""):
    """Return dict(existed, value, type) for a registry value."""
    try:
        root = HIVES[hive]
    except KeyError:
        root = hive
    try:
        with winreg.OpenKey(root, path, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as k:
            val, typ = winreg.QueryValueEx(k, name)
            return {"existed": True, "value": _decode_reg_value(val, typ), "type": REG_TO_TYPE.get(typ, "sz"),
                    "b64": typ == winreg.REG_BINARY}
    except FileNotFoundError:
        return {"existed": False, "value": None, "type": "sz", "b64": False}
    except OSError as e:
        # Key exists but value missing is FileNotFoundError; access denied etc.
        return {"existed": False, "value": None, "type": "sz", "b64": False, "error": str(e)}


def reg_exists(hive, path):
    try:
        with winreg.OpenKey(HIVES[hive], path, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY):
            return True
    except OSError:
        return False


def reg_write(hive, path, name, value, typ="sz"):
    """Write a registry value. `value` may be int, str, list (multi) or base64 (binary)."""
    rt = TYPE_TO_REG.get(typ, winreg.REG_SZ) if isinstance(typ, str) else typ
    if rt == winreg.REG_BINARY:
        data = base64.b64decode(value) if isinstance(value, str) else bytes(value)
    elif rt == winreg.REG_DWORD:
        data = int(value) & 0xFFFFFFFF
    elif rt == winreg.REG_QWORD:
        data = int(value)
    elif rt == winreg.REG_MULTI_SZ:
        data = list(value or [])
    elif rt == winreg.REG_SZ:
        data = str(value)
    else:
        data = value
    with winreg.CreateKeyEx(HIVES[hive], path, 0, winreg.KEY_SET_VALUE | winreg.KEY_WOW64_64KEY) as k:
        winreg.SetValueEx(k, name, 0, rt, data)


def reg_delete_value(hive, path, name=""):
    try:
        with winreg.OpenKey(HIVES[hive], path, 0, winreg.KEY_SET_VALUE | winreg.KEY_WOW64_64KEY) as k:
            winreg.DeleteValue(k, name)
            return True
    except FileNotFoundError:
        return False


def reg_delete_key_if_empty(hive, path):
    try:
        with winreg.OpenKey(HIVES[hive], path, 0, winreg.KEY_ALL_ACCESS | winreg.KEY_WOW64_64KEY) as k:
            subkeys, values, _ = winreg.QueryInfoKey(k)
            if subkeys == 0 and values == 0:
                winreg.DeleteKey(HIVES[hive], path)
                return True
    except OSError:
        pass
    return False


def reg_subkeys(hive, path):
    out = []
    try:
        with winreg.OpenKey(HIVES[hive], path, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as k:
            i = 0
            while True:
                try:
                    out.append(winreg.EnumKey(k, i))
                    i += 1
                except OSError:
                    break
    except OSError:
        pass
    return out


def reg_enum_values(hive, path):
    """Yield (name, value, type) for every value in a key."""
    out = {}
    try:
        with winreg.OpenKey(HIVES[hive], path, 0, winreg.KEY_READ | winreg.KEY_WOW64_64KEY) as k:
            i = 0
            while True:
                try:
                    n, v, t = winreg.EnumValue(k, i)
                    out[n] = (v, REG_TO_TYPE.get(t, "sz"))
                    i += 1
                except OSError:
                    break
    except OSError:
        pass
    return out


def reg_backup_item(hive, path, name=""):
    st = reg_read(hive, path, name)
    return {"kind": "reg", "hive": hive, "path": path, "name": name,
            "existed": st["existed"], "value": st["value"], "type": st["type"]}


def reg_restore_item(item):
    if item.get("existed"):
        typ = item.get("type", "sz")
        val = item.get("value")
        reg_write(item["hive"], item["path"], item["name"], val, typ)
    else:
        reg_delete_value(item["hive"], item["path"], item["name"])
        # Remove the key if we created it and it is now completely empty and has a CLSID-like tail
        # (only safe for deep keys; top-level app keys are left alone).
        reg_delete_key_if_empty(item["hive"], item["path"])


# ───────────────────────── Processes ─────────────────────────

def _decode(data: bytes) -> str:
    if not data:
        return ""
    for enc in ("utf-8", "mbcs", "cp1252"):
        try:
            return data.decode(enc)
        except Exception:
            continue
    return data.decode("utf-8", "replace")


def run(cmd, timeout=60):
    """Run a command (list or string). Returns (returncode, stdout, stderr)."""
    if isinstance(cmd, str):
        cmd = ["cmd", "/c", cmd] if cmd.upper().startswith(("NET ", "SC ", "DEL ")) else cmd
        shell = not isinstance(cmd, list)
    else:
        shell = False
    try:
        p = subprocess.run(cmd, capture_output=True, timeout=timeout, shell=shell,
                           creationflags=CREATE_NO_WINDOW)
        return p.returncode, _decode(p.stdout).strip(), _decode(p.stderr).strip()
    except FileNotFoundError as e:
        return 127, "", str(e)
    except subprocess.TimeoutExpired:
        return 124, "", "Command timed out"
    except Exception as e:  # noqa: BLE001
        return 1, "", str(e)


def run_ps(script, timeout=90):
    """Run a PowerShell script (UTF-8 safe). Returns (rc, stdout, stderr)."""
    preamble = ("$ErrorActionPreference = 'Stop'; "
                "$ProgressPreference = 'SilentlyContinue'; "
                "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; ")
    full = preamble + script
    enc = base64.b64encode(full.encode("utf-16-le")).decode("ascii")
    return run(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass",
                "-EncodedCommand", enc], timeout=timeout)


def run_ps_json(script, timeout=90):
    """Run a PowerShell script expected to emit JSON. Returns (ok, data_or_error)."""
    rc, out, err = run_ps(script, timeout=timeout)
    if rc != 0:
        return False, (err or out or "PowerShell failed").strip()
    out = out.strip()
    if not out:
        return True, None
    # Sometimes a warning is printed before the JSON: take from the first bracket.
    start = min([i for i in (out.find("["), out.find("{")) if i >= 0], default=-1)
    if start > 0:
        out = out[start:]
    try:
        return True, json.loads(out)
    except Exception as e:  # noqa: BLE001
        return False, f"Bad JSON from PowerShell: {e}: {out[:300]}"


def flush_dns():
    """Flush the Windows DNS resolver cache. Returns (ok, message).

    Uses Clear-DnsClientCache, which works both elevated and as a standard user
    (ipconfig /flushdns requires elevation on newer Windows 11 builds).
    """
    rc, out, err = run_ps("Clear-DnsClientCache -ErrorAction Stop; 'OK'", timeout=30)
    ok = rc == 0 and "OK" in out
    return ok, ("" if ok else (err or out or "Clear-DnsClientCache failed").strip())


def fmt_bytes(n):
    n = float(n or 0)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024 or unit == "TB":
            return f"{n:.2f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024.0
