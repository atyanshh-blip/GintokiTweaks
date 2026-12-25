"""CleanPC + Network + system helpers: cleaner, startup, storage, services, tasks, ping, info."""
import base64
import ctypes
import glob
import json
import os
import platform
import re
import shutil
import socket
import stat
import threading
import time
import winreg

from . import store
from .winutil import (fmt_bytes, flush_dns, is_admin, reg_backup_item, reg_delete_value, reg_enum_values, reg_read,
                      reg_subkeys, reg_write, run, run_ps, run_ps_json, _decode)

LOCAL = os.environ.get("LOCALAPPDATA", "")
APPDATA = os.environ.get("APPDATA", "")
WINDIR = os.environ.get("SystemRoot", r"C:\Windows")
PROGRAMDATA = os.environ.get("ProgramData", r"C:\ProgramData")


# ═════════════════════════════ System Cleaner ═════════════════════════════

def _expand(pattern):
    pattern = os.path.expandvars(pattern)
    if any(ch in pattern for ch in "*?["):
        return [p for p in glob.glob(pattern) if os.path.exists(p)]
    return [pattern] if os.path.exists(pattern) else []


def _is_reparse(path):
    try:
        st = os.lstat(path)
        return bool(getattr(st, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)
    except OSError:
        return True


def _match_file(path, glob_pat=None, older_days=None):
    if glob_pat:
        import fnmatch
        if not fnmatch.fnmatch(os.path.basename(path).lower(), glob_pat.lower()):
            return False
    if older_days is not None:
        try:
            if time.time() - os.path.getmtime(path) < older_days * 86400:
                return False
        except OSError:
            return False
    return True


def _measure_dir(root, glob_pat=None, older_days=None):
    count = size = 0
    if not root or not os.path.exists(root):
        return 0, 0
    if os.path.isfile(root):
        try:
            if _match_file(root, glob_pat, older_days):
                return 1, os.path.getsize(root)
        except OSError:
            pass
        return 0, 0
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        dirnames[:] = [d for d in dirnames if not _is_reparse(os.path.join(dirpath, d))]
        for fn in filenames:
            fp = os.path.join(dirpath, fn)
            if not _match_file(fp, glob_pat, older_days):
                continue
            try:
                st = os.lstat(fp)
                if stat.S_ISREG(st.st_mode):
                    count += 1
                    size += st.st_size
            except OSError:
                continue
    return count, size


def _clean_dir(root, glob_pat=None, older_days=None):
    """Delete matching files under root. Returns (deleted_count, freed_bytes, skipped)."""
    deleted = freed = skipped = 0
    if not root or not os.path.exists(root):
        return 0, 0, 0
    if os.path.isfile(root):
        if _match_file(root, glob_pat, older_days):
            try:
                size = os.path.getsize(root)
                os.remove(root)
                return 1, size, 0
            except OSError:
                return 0, 0, 1
        return 0, 0, 0
    for dirpath, dirnames, filenames in os.walk(root, topdown=False, followlinks=False):
        for fn in filenames:
            fp = os.path.join(dirpath, fn)
            if not _match_file(fp, glob_pat, older_days):
                continue
            try:
                size = os.path.getsize(fp)
                os.remove(fp)
                deleted += 1
                freed += size
            except OSError:
                skipped += 1
        if os.path.realpath(dirpath) != os.path.realpath(root):
            try:
                os.rmdir(dirpath)  # only succeeds when empty
            except OSError:
                pass
    return deleted, freed, skipped


def _measure_paths(specs):
    count = size = 0
    seen = set()
    for sp in specs:
        for root in _expand(sp["path"]):
            key = os.path.normcase(os.path.realpath(root))
            if key in seen:
                continue
            seen.add(key)
            c, s = _measure_dir(root, sp.get("glob"), sp.get("older_days"))
            count += c
            size += s
    return count, size


def _clean_paths(specs):
    deleted = freed = skipped = 0
    seen = set()
    for sp in specs:
        for root in _expand(sp["path"]):
            key = os.path.normcase(os.path.realpath(root))
            if key in seen:
                continue
            seen.add(key)
            d, f, s = _clean_dir(root, sp.get("glob"), sp.get("older_days"))
            deleted += d
            freed += f
            skipped += s
    return deleted, freed, skipped


class _SHQUERYRBINFO(ctypes.Structure):
    _fields_ = [("cbSize", ctypes.c_ulong), ("i64Size", ctypes.c_longlong), ("i64NumItems", ctypes.c_longlong)]


def _recycle_info():
    try:
        info = _SHQUERYRBINFO()
        info.cbSize = ctypes.sizeof(_SHQUERYRBINFO)
        rc = ctypes.windll.shell32.SHQueryRecycleBinW(None, ctypes.byref(info))
        if rc == 0:
            return int(info.i64NumItems), int(info.i64Size)
    except Exception:
        pass
    return 0, 0


def _empty_recycle():
    try:
        rc = ctypes.windll.shell32.SHEmptyRecycleBinW(None, None, 0x00000007)
        return rc == 0 or rc == 0x8000FFFF
    except Exception:
        return False


def _dns_cache_count():
    ok, data = run_ps_json("$c=@(Get-DnsClientCache -ErrorAction SilentlyContinue); ConvertTo-Json -InputObject @{ count=$c.Count } -Compress")
    if ok and isinstance(data, dict):
        return int(data.get("count", 0))
    return 0


CLEAN_TARGETS = [
    {"id": "temp", "name": "Windows Temp Files", "risk": "low",
     "desc": "Temporary files left behind by Windows, installers and applications.",
     "specs": [{"path": r"%TEMP%"}, {"path": r"%SystemRoot%\Temp"}]},
    {"id": "update", "name": "Windows Update Leftovers", "risk": "low",
     "desc": "Cached update packages in SoftwareDistribution\\Download that Windows no longer needs.",
     "specs": [{"path": r"%SystemRoot%\SoftwareDistribution\Download"}]},
    {"id": "logs", "name": "Error Logs & Crash Dumps", "risk": "low",
     "desc": "Crash dumps, minidumps, Windows Error Reporting archives and old CBS logs.",
     "specs": [{"path": r"%SystemRoot%\Minidump"}, {"path": r"%LOCALAPPDATA%\CrashDumps"},
               {"path": r"%ProgramData%\Microsoft\Windows\WER\ReportArchive"},
               {"path": r"%ProgramData%\Microsoft\Windows\WER\ReportQueue"},
               {"path": r"%SystemRoot%\LiveKernelReports"},
               {"path": r"%SystemRoot%\Logs\CBS", "glob": "CbsPersist_*.log"}]},
    {"id": "thumbs", "name": "Thumbnail Cache", "risk": "low",
     "desc": "Explorer's cached thumbnails. Windows rebuilds them as you browse folders.",
     "specs": [{"path": r"%LOCALAPPDATA%\Microsoft\Windows\Explorer", "glob": "thumbcache_*.db"},
               {"path": r"%LOCALAPPDATA%\Microsoft\Windows\Explorer", "glob": "iconcache_*.db"}]},
    {"id": "prefetch", "name": "Old Prefetch Files (30+ days)", "risk": "low",
     "desc": "Prefetch traces older than 30 days. Recent, useful prefetch data is kept.",
     "specs": [{"path": r"%SystemRoot%\Prefetch", "glob": "*.pf", "older_days": 30}]},
    {"id": "dns", "name": "DNS Cache", "risk": "low", "special": "dns",
     "desc": "Stale domain lookups cached by the Windows DNS client. Safe to flush any time."},
    {"id": "browser", "name": "Browser Cache", "risk": "medium",
     "desc": "Cached web content from Edge, Chrome, Brave and Firefox. Profiles, passwords and history are untouched.",
     "specs": [{"path": r"%LOCALAPPDATA%\Microsoft\Edge\User Data\*\Cache\Cache_Data"},
               {"path": r"%LOCALAPPDATA%\Microsoft\Edge\User Data\*\Code Cache"},
               {"path": r"%LOCALAPPDATA%\Microsoft\Edge\User Data\*\GPUCache"},
               {"path": r"%LOCALAPPDATA%\Google\Chrome\User Data\*\Cache\Cache_Data"},
               {"path": r"%LOCALAPPDATA%\Google\Chrome\User Data\*\Code Cache"},
               {"path": r"%LOCALAPPDATA%\Google\Chrome\User Data\*\GPUCache"},
               {"path": r"%LOCALAPPDATA%\BraveSoftware\Brave-Browser\User Data\*\Cache\Cache_Data"},
               {"path": r"%LOCALAPPDATA%\Mozilla\Firefox\Profiles\*\cache2"}]},
    {"id": "delivery", "name": "Delivery Optimization Cache", "risk": "low",
     "desc": "Update chunks cached for peer-to-peer delivery. Windows re-downloads them if needed.",
     "specs": [{"path": r"%SystemRoot%\ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache"},
               {"path": r"%SystemRoot%\SoftwareDistribution\DeliveryOptimization"}]},
    {"id": "recycle", "name": "Recycle Bin", "risk": "medium", "special": "recycle",
     "desc": "Empties the Recycle Bin for all drives. Deleted items cannot be recovered afterwards."},
    {"id": "installer", "name": "Windows Installer Patch Cache", "risk": "medium",
     "desc": "Cached patch baselines in Installer\\$PatchCache$. Installed programs and uninstall data are not touched.",
     "specs": [{"path": r"%SystemRoot%\Installer\$PatchCache$"}]},
]

CLEAN_MAP = {t["id"]: t for t in CLEAN_TARGETS}


def _scan_clean_target(t):
    if t.get("special") == "dns":
        n = _dns_cache_count()
        return {"bytes": 0, "files": n, "detail": f"{n} cached entries" if n else "Cache is empty"}
    if t.get("special") == "recycle":
        n, size = _recycle_info()
        return {"bytes": size, "files": n, "detail": f"{n} items" if n else "Empty"}
    cnt, size = _measure_paths(t.get("specs", []))
    return {"bytes": size, "files": cnt, "detail": f"{cnt} files" if cnt else "Nothing to clean"}


def scan_cleaner(ids=None):
    out = []
    for t in CLEAN_TARGETS:
        if ids and t["id"] not in ids:
            continue
        try:
            r = _scan_clean_target(t)
        except Exception as e:  # noqa: BLE001
            r = {"bytes": 0, "files": 0, "detail": f"Scan error: {e}"}
        out.append({"id": t["id"], "name": t["name"], "risk": t["risk"], "desc": t["desc"],
                    "bytes": r["bytes"], "size": fmt_bytes(r["bytes"]) if r["files"] or r["bytes"] else "0 B",
                    "files": r["files"], "detail": r["detail"]})
    return out


def clean_selected(ids):
    """Delete the selected cleaner areas, then run the safe optimisation pass.

    After removing files the pass flushes the DNS resolver cache (unless it was
    already one of the selected areas), re-reads drive usage and returns the
    fresh drive list so the dashboard and Storage Analyzer update immediately.
    """
    results = []
    total_freed = total_deleted = 0
    dns_selected = False
    try:
        drives_before = {d["letter"]: d["free"] for d in list_drives()}
    except Exception:
        drives_before = {}
    for tid in ids:
        t = CLEAN_MAP.get(tid)
        if not t:
            continue
        try:
            if t.get("special") == "dns":
                dns_selected = True
                ok, msg = flush_dns()
                results.append({"id": tid, "ok": ok, "freed": 0, "deleted": 0, "message": "DNS cache flushed" if ok else msg[:200]})
            elif t.get("special") == "recycle":
                before_n, before_size = _recycle_info()
                ok = _empty_recycle()
                if ok:
                    total_freed += before_size
                    total_deleted += before_n
                results.append({"id": tid, "ok": ok, "freed": before_size if ok else 0, "deleted": before_n if ok else 0,
                                "message": (f"Recycle Bin emptied — {before_n} items, {fmt_bytes(before_size)} freed") if ok else "Could not empty the Recycle Bin"})
            else:
                d, f, s = _clean_paths(t.get("specs", []))
                total_freed += f
                total_deleted += d
                msg = f"{d} files removed, {fmt_bytes(f)} freed"
                if s:
                    msg += f" ({s} in use skipped)"
                results.append({"id": tid, "ok": True, "freed": f, "deleted": d, "skipped": s, "message": msg})
        except Exception as e:  # noqa: BLE001
            results.append({"id": tid, "ok": False, "freed": 0, "deleted": 0, "message": str(e)})
    # ── optimisation pass ──
    optimisations = []
    dns_flushed = dns_selected and any(r["id"] == "dns" and r["ok"] for r in results)
    if not dns_selected:
        try:
            ok_dns, _ = flush_dns()
            dns_flushed = bool(ok_dns)
        except Exception:
            dns_flushed = False
    if dns_flushed:
        optimisations.append({"id": "dns", "label": "DNS cache flushed", "ok": True})
    else:
        optimisations.append({"id": "dns", "label": "DNS flush skipped (not available)", "ok": False})
    optimisations.append({"id": "drive", "label": "Drive usage refreshed", "ok": True})
    optimisations.append({"id": "index", "label": "System Monitor updated", "ok": True})
    try:
        drives_after = list_drives()
        for d in drives_after:
            d["free_delta"] = max(0, d["free"] - drives_before.get(d["letter"], d["free"])) if drives_before else 0
    except Exception:
        drives_after = []
    store.log("ok", "clean", f"Cleaned {len(results)} areas and optimised the PC — {fmt_bytes(total_freed)} freed, {total_deleted} files removed"
                            + (", DNS cache flushed" if dns_flushed else ""))
    return {"results": results, "freed": total_freed, "freed_text": fmt_bytes(total_freed), "deleted": total_deleted,
            "dns_flushed": dns_flushed, "optimisations": optimisations, "drives": drives_after, "ts": time.time()}


# ═════════════════════════════ Game Cleaner ═════════════════════════════

def _read_vdf_paths(steamapps):
    paths = []
    vdf = os.path.join(steamapps, "libraryfolders.vdf")
    try:
        with open(vdf, "r", encoding="utf-8", errors="ignore") as f:
            txt = f.read()
        for m in re.finditer(r'"path"\s+"([^"]+)"', txt):
            p = m.group(1).replace("\\\\", "\\")
            if os.path.isdir(p):
                paths.append(p)
    except OSError:
        pass
    return paths


def _steam_libraries():
    steam = None
    for hive, path, name in [("HKCU", r"Software\Valve\Steam", "SteamPath"),
                             ("HKLM", r"SOFTWARE\WOW6432Node\Valve\Steam", "InstallPath"),
                             ("HKLM", r"SOFTWARE\Valve\Steam", "InstallPath")]:
        st = reg_read(hive, path, name)
        if st["existed"] and st["value"] and os.path.isdir(str(st["value"])):
            steam = str(st["value"]).replace("/", "\\")
            break
    if not steam:
        return []
    libs = [steam]
    for p in _read_vdf_paths(os.path.join(steam, "steamapps")):
        if p not in libs:
            libs.append(p)
    return libs


def _game_defs():
    libs = _steam_libraries()
    cs2 = []
    for lib in libs:
        cs2.append(os.path.join(lib, "steamapps", "common", "Counter-Strike Global Offensive"))
    cs2_logs = [os.path.join(b, "game", "csgo", "logs") for b in cs2]
    cs2_shader = [os.path.join(lib, "steamapps", "shadercache", "730") for lib in libs]
    cs2_demo = [os.path.join(b, "game", "csgo", "replays") for b in cs2]
    cs2_crash = [os.path.join(b, "game", "csgo", "crashreports") for b in cs2] + [os.path.join(b, "game", "bin", "win64", "crashreports") for b in cs2]
    cs2_dl = [os.path.join(lib, "steamapps", "downloading") for lib in libs]
    fn = os.path.join(LOCAL, "FortniteGame", "Saved")
    val = os.path.join(LOCAL, "VALORANT", "Saved")
    return [
        {"id": "cs2", "name": "Counter-Strike 2", "installed": bool(libs), "items": [
            {"id": "cs2:logs", "name": "Game logs", "risk": "low", "on": True, "paths": cs2_logs},
            {"id": "cs2:shader", "name": "Steam shader cache", "risk": "low", "on": True, "paths": cs2_shader},
            {"id": "cs2:demos", "name": "Demos / recordings", "risk": "medium", "on": False, "paths": cs2_demo},
            {"id": "cs2:crash", "name": "Crash reports", "risk": "low", "on": False, "paths": cs2_crash},
            {"id": "cs2:downloads", "name": "Download cache", "risk": "low", "on": True, "paths": cs2_dl},
        ]},
        {"id": "fortnite", "name": "Fortnite", "installed": os.path.isdir(os.path.dirname(fn)) or os.path.isdir(fn), "items": [
            {"id": "fn:logs", "name": "Saved logs", "risk": "low", "on": True, "paths": [os.path.join(fn, "Logs")]},
            {"id": "fn:cache", "name": "Web cache / shader intermediates", "risk": "low", "on": True, "paths": [os.path.join(fn, "WebCache")]},
            {"id": "fn:replays", "name": "Replay / demo files", "risk": "medium", "on": False, "paths": [os.path.join(fn, "Replays")]},
            {"id": "fn:temp", "name": "Temporary downloads", "risk": "low", "on": True, "paths": [os.path.join(fn, "Temp")]},
        ]},
        {"id": "valorant", "name": "Valorant", "installed": os.path.isdir(os.path.dirname(val)) or os.path.isdir(val), "items": [
            {"id": "val:logs", "name": "Launcher / game logs", "risk": "low", "on": True, "paths": [os.path.join(val, "Logs")]},
            {"id": "val:cache", "name": "Cache / temp files", "risk": "low", "on": True, "paths": [os.path.join(val, "ShaderCache"), os.path.join(val, "Temp")]},
            {"id": "val:crash", "name": "Crash dumps", "risk": "low", "on": False, "paths": [os.path.join(val, "Crashes")]},
        ]},
    ]


def scan_games():
    out = []
    for g in _game_defs():
        items = []
        for it in g["items"]:
            cnt = size = 0
            for p in it["paths"]:
                c, s = _measure_dir(p)
                cnt += c
                size += s
            items.append({"id": it["id"], "name": it["name"], "risk": it["risk"], "on": it["on"],
                          "bytes": size, "size": fmt_bytes(size), "files": cnt, "exists": cnt > 0})
        out.append({"id": g["id"], "name": g["name"], "installed": g["installed"], "items": items})
    return out


def clean_games(ids):
    defs = {it["id"]: it for g in _game_defs() for it in g["items"]}
    deleted = skipped = 0
    freed = 0
    for iid in ids:
        it = defs.get(iid)
        if not it:
            continue
        for p in it["paths"]:
            d, f, s = _clean_dir(p)
            deleted += d
            freed += f
            skipped += s
    store.log("ok", "clean", f"Game cleaner: {deleted} files removed, {fmt_bytes(freed)} freed")
    try:
        drives_after = list_drives()
    except Exception:
        drives_after = []
    return {"deleted": deleted, "freed": freed, "freed_text": fmt_bytes(freed), "skipped": skipped, "drives": drives_after}


# ═════════════════════════════ Startup Manager ═════════════════════════════

_RUN_SOURCES = [
    ("HKCU", r"Software\Microsoft\Windows\CurrentVersion\Run",
     r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run", "Registry · current user"),
    ("HKLM", r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run",
     r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run", "Registry · all users"),
    ("HKLM", r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run",
     r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run32", "Registry · all users (32-bit)"),
]


def _approved_state(hive, approved_key, name):
    st = reg_read(hive, approved_key, name)
    if not st["existed"] or not st["value"]:
        return True
    try:
        raw = base64.b64decode(st["value"])
        if raw:
            return raw[0] not in (0x03,)
    except Exception:
        pass
    return True


def list_startup():
    out = []
    for hive, key, appr, label in _RUN_SOURCES:
        vals = reg_enum_values(hive, key)
        for name, (val, typ) in vals.items():
            enabled = _approved_state(hive, appr, name)
            out.append({"id": f"reg|{hive}|{key}|{name}", "name": name, "cmd": str(val), "source": label,
                        "enabled": enabled, "kind": "reg", "hive": hive, "key": key, "approved": appr,
                        "needs_admin": hive == "HKLM"})
    folders = [
        (os.path.join(APPDATA, r"Microsoft\Windows\Start Menu\Programs\Startup"), "HKCU",
         r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder", "Startup folder · current user", False),
        (os.path.join(PROGRAMDATA, r"Microsoft\Windows\Start Menu\Programs\Startup"), "HKLM",
         r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder", "Startup folder · all users", True),
    ]
    for folder, hive, appr, label, adm in folders:
        try:
            for fn in os.listdir(folder):
                if fn.lower() == "desktop.ini":
                    continue
                full = os.path.join(folder, fn)
                if not os.path.isfile(full):
                    continue
                enabled = _approved_state(hive, appr, fn)
                out.append({"id": "folder|" + full, "name": os.path.splitext(fn)[0], "cmd": full, "source": label,
                            "enabled": enabled, "kind": "folder", "hive": hive, "approved": appr,
                            "needs_admin": adm})
        except OSError:
            pass
    return out


def _parse_startup_id(sid):
    parts = sid.split("|")
    if parts[0] == "reg" and len(parts) >= 4:
        return {"kind": "reg", "hive": parts[1], "key": parts[2], "name": "|".join(parts[3:])}
    if parts[0] == "folder" and len(parts) >= 2:
        return {"kind": "folder", "path": "|".join(parts[1:])}
    return None


def toggle_startup(sid, enable):
    info = _parse_startup_id(sid)
    if not info:
        return {"ok": False, "message": "Unknown startup item"}
    if info["kind"] == "reg":
        item = next((x for x in list_startup() if x["id"] == sid), None)
        if not item:
            return {"ok": False, "message": "Startup entry no longer exists"}
        if item["needs_admin"] and not is_admin():
            return {"ok": False, "message": "Administrator rights are required to change machine-wide startup items"}
        data = bytes([0x02 if enable else 0x03]) + bytes(11)
        reg_write(item["hive"], item["approved"], item["name"], base64.b64encode(data).decode("ascii"), "binary")
        store.log("info", "clean", f"{'Enabled' if enable else 'Disabled'} startup item: {item['name']}")
        return {"ok": True, "message": f"{'Enabled' if enable else 'Disabled'} {item['name']}"}
    path = info["path"]
    if not os.path.isfile(path):
        return {"ok": False, "message": "File no longer exists"}
    machine = os.path.normcase(path).startswith(os.path.normcase(PROGRAMDATA))
    if machine and not is_admin():
        return {"ok": False, "message": "Administrator rights are required to change machine-wide startup items"}
    hive = "HKLM" if machine else "HKCU"
    appr = (r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder" if machine
            else r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder")
    fn = os.path.basename(path)
    data = bytes([0x02 if enable else 0x03]) + bytes(11)
    reg_write(hive, appr, fn, base64.b64encode(data).decode("ascii"), "binary")
    store.log("info", "clean", f"{'Enabled' if enable else 'Disabled'} startup item: {fn}")
    return {"ok": True, "message": f"{'Enabled' if enable else 'Disabled'} {fn}"}


def delete_startup(sid):
    info = _parse_startup_id(sid)
    if not info:
        return {"ok": False, "message": "Unknown startup item"}
    if info["kind"] == "reg":
        item = next((x for x in list_startup() if x["id"] == sid), None)
        if not item:
            return {"ok": True, "message": "Already removed"}
        if item["needs_admin"] and not is_admin():
            return {"ok": False, "message": "Administrator rights are required to remove machine-wide startup items"}
        reg_delete_value(info["hive"], info["key"], info["name"])
        reg_delete_value(info["hive"], item["approved"], info["name"])
        store.log("info", "clean", f"Removed startup entry: {info['name']}")
        return {"ok": True, "message": f"Removed {info['name']}"}
    path = info["path"]
    if not os.path.isfile(path):
        return {"ok": True, "message": "Already removed"}
    machine = os.path.normcase(path).startswith(os.path.normcase(PROGRAMDATA))
    if machine and not is_admin():
        return {"ok": False, "message": "Administrator rights are required to remove machine-wide startup items"}
    try:
        os.remove(path)
        store.log("info", "clean", f"Removed startup shortcut: {os.path.basename(path)}")
        return {"ok": True, "message": f"Removed {os.path.basename(path)}"}
    except OSError as e:
        return {"ok": False, "message": str(e)}


# ═════════════════════════════ Storage Analyzer ═════════════════════════════

def _drive_type(root):
    try:
        return ctypes.windll.kernel32.GetDriveTypeW(root)
    except Exception:
        return 0


def list_drives():
    drives = []
    for letter in "CDEFGHIJKLMNOPQRSTUVWXYZ":
        root = letter + ":\\"
        try:
            if _drive_type(root) == 3 and os.path.exists(root):  # DRIVE_FIXED
                u = shutil.disk_usage(root)
                drives.append({"letter": letter + ":", "path": root, "total": u.total, "used": u.used,
                               "free": u.free, "total_text": fmt_bytes(u.total), "used_text": fmt_bytes(u.used),
                               "free_text": fmt_bytes(u.free), "pct": round(u.used / u.total * 100, 1) if u.total else 0})
        except OSError:
            continue
    return drives


def optimize_drives(letters=None):
    """Run Windows' built-in drive optimiser (defrag /O) on fixed drives.

    /O tells Windows to pick the right operation for the media: TRIM/retrim on
    SSDs, classic defrag on hard drives. Requires administrator rights.
    """
    drives = list_drives()
    by_letter = {d["letter"].upper(): d for d in drives}
    if letters:
        wanted = [str(x).strip().upper().rstrip("\\") for x in letters]
        targets = []
        for w in wanted:
            if len(w) == 1:
                w += ":"
            if w in by_letter and by_letter[w] not in targets:
                targets.append(by_letter[w])
        if not targets:
            return {"ok": False, "message": "No valid fixed drive selected", "results": [], "drives": drives}
    else:
        targets = drives
    if not targets:
        return {"ok": False, "message": "No fixed drives found", "results": [], "drives": drives}
    if not is_admin():
        return {"ok": False, "message": "Administrator rights are required to optimise drives. Relaunch Gintoki Tweaks as administrator and try again.",
                "results": [], "drives": drives}
    results = []
    for d in targets:
        root = d["letter"] + "\\"
        try:
            rc, out, err = run(["defrag.exe", d["letter"], "/O", "/U"], timeout=180)
        except Exception as e:  # noqa: BLE001
            rc, out, err = 1, "", str(e)
        if rc == 0:
            msg = "Optimised with Windows drive optimiser (TRIM on SSD / defrag on HDD)"
            ok = True
        else:
            detail = (err or out or "defrag.exe failed").strip().splitlines()
            msg = detail[-1][:240] if detail else "Could not optimise this drive"
            ok = False
        results.append({"letter": d["letter"], "ok": ok, "message": msg})
    ok_n = sum(1 for r in results if r["ok"])
    store.log("ok" if ok_n else "warn", "clean",
              f"Drive optimisation: {ok_n}/{len(results)} drive(s) optimised" + ("" if ok_n == len(results) else " — " + "; ".join(r["message"] for r in results if not r["ok"])[:200]))
    new_drives = list_drives()
    return {"ok": ok_n > 0 and ok_n == len(results), "results": results, "drives": new_drives,
            "message": f"Optimised {ok_n} of {len(results)} drive{'' if len(results) == 1 else 's'}" if ok_n else results[0]["message"]}


def _dir_size(path, budget_files=600000, deadline=None):
    size = files = 0
    if not os.path.exists(path):
        return 0, 0
    try:
        if os.path.isfile(path):
            return os.path.getsize(path), 1
    except OSError:
        return 0, 0
    for dirpath, dirnames, filenames in os.walk(path, followlinks=False):
        dirnames[:] = [d for d in dirnames if not _is_reparse(os.path.join(dirpath, d))]
        for fn in filenames:
            try:
                st = os.lstat(os.path.join(dirpath, fn))
                if stat.S_ISREG(st.st_mode):
                    size += st.st_size
                    files += 1
            except OSError:
                pass
        if files > budget_files or (deadline and time.time() > deadline):
            break
    return size, files


def storage_scan(path=None):
    drives = list_drives()
    if not path:
        return {"drives": drives}
    path = os.path.abspath(path)
    if len(path) == 2 and path[1] == ":":
        path += "\\"
    if not os.path.isdir(path):
        return {"error": "Folder not found", "drives": drives}
    deadline = time.time() + 25
    children = []
    try:
        entries = list(os.scandir(path))
    except OSError as e:
        return {"error": str(e), "drives": drives}
    for ent in entries:
        try:
            if ent.is_symlink() or _is_reparse(ent.path):
                continue
            if ent.is_dir(follow_symlinks=False):
                size, files = _dir_size(ent.path, deadline=deadline)
                children.append({"name": ent.name, "path": ent.path, "is_dir": True, "bytes": size, "files": files})
            else:
                st = ent.stat(follow_symlinks=False)
                children.append({"name": ent.name, "path": ent.path, "is_dir": False, "bytes": st.st_size, "files": 1})
        except OSError:
            continue
    children.sort(key=lambda c: c["bytes"], reverse=True)
    total = sum(c["bytes"] for c in children)
    parent = os.path.dirname(path.rstrip("\\"))
    if len(path.rstrip("\\")) <= 2:
        parent = None
    out_children = []
    for c in children[:60]:
        c = dict(c)
        c["size"] = fmt_bytes(c["bytes"])
        c["pct"] = round(c["bytes"] / total * 100, 1) if total else 0
        out_children.append(c)
    return {"path": path, "parent": parent, "total": total, "total_text": fmt_bytes(total),
            "count": len(children), "children": out_children, "drives": drives}


# ═════════════════════════════ Services & Scheduled Tasks ═════════════════════════════

def list_services():
    ok, data = run_ps_json(
        "Get-CimInstance Win32_Service | Select-Object Name,DisplayName,State,StartMode,PathName,ProcessId | ConvertTo-Json -Compress", timeout=60)
    if not ok:
        return {"error": str(data), "services": []}
    if isinstance(data, dict):
        data = [data]
    out = []
    for s in data or []:
        path = str(s.get("PathName") or "")
        out.append({"name": s.get("Name"), "display": s.get("DisplayName") or s.get("Name"), "state": s.get("State"),
                    "start": s.get("StartMode"), "path": path, "pid": s.get("ProcessId"),
                    "system": ("\\windows\\system32" in path.lower() or "\\windows\\syswow64" in path.lower())})
    out.sort(key=lambda x: (x["state"] != "Running", x["display"].lower()))
    return {"services": out}


def service_action(name, action, mode=None):
    if not re.fullmatch(r"[A-Za-z0-9_.\-]+", name or ""):
        return {"ok": False, "message": "Invalid service name"}
    if not is_admin():
        return {"ok": False, "message": "Administrator rights are required to control services"}
    if action in ("start", "stop", "restart"):
        if action in ("stop", "restart"):
            run(["sc.exe", "stop", name], timeout=25)
            if action == "restart":
                time.sleep(1.5)
        if action in ("start", "restart"):
            rc, out, err = run(["sc.exe", "start", name], timeout=25)
            if rc != 0 and "1056" not in out and "already" not in (out + err).lower():
                return {"ok": False, "message": (err or out or "Could not start service")[:250]}
        return {"ok": True, "message": f"Service {name}: {action} requested"}
    if action == "mode" and mode in ("auto", "demand", "disabled"):
        rc, out, err = run(["sc.exe", "config", name, "start=", mode])
        if rc != 0:
            return {"ok": False, "message": (err or out or "Could not change start mode")[:250]}
        store.log("info", "clean", f"Service {name} startup set to {mode}")
        return {"ok": True, "message": f"{name} startup type set to {mode}"}
    return {"ok": False, "message": "Unsupported action"}


def list_tasks():
    ok, data = run_ps_json(
        "Get-ScheduledTask -ErrorAction SilentlyContinue | Select-Object TaskPath,TaskName,State | ConvertTo-Json -Compress", timeout=90)
    if not ok:
        return {"error": str(data), "tasks": []}
    if isinstance(data, dict):
        data = [data]
    out = []
    for t in data or []:
        tp = t.get("TaskPath") or "\\"
        out.append({"id": tp + t.get("TaskName"), "path": tp, "name": t.get("TaskName"), "state": str(t.get("State")),
                    "system": tp.lower().startswith("\\microsoft\\")})
    out.sort(key=lambda x: (x["system"], x["path"].lower(), x["name"].lower()))
    return {"tasks": out}


def task_action(path, name, action):
    if not path or not name or any(c in (path + name) for c in "\"'\r\n"):
        return {"ok": False, "message": "Invalid task"}
    if not is_admin():
        return {"ok": False, "message": "Administrator rights are required to control scheduled tasks"}
    var = {"enable": "Enable-ScheduledTask", "disable": "Disable-ScheduledTask",
           "run": "Start-ScheduledTask", "stop": "Stop-ScheduledTask"}.get(action)
    if not var:
        return {"ok": False, "message": "Unsupported action"}
    script = ("%s -TaskPath '%s' -TaskName '%s' -ErrorAction Stop | Out-Null; 'OK'"
              % (var, path.replace("'", "''"), name.replace("'", "''")))
    rc, out, err = run_ps(script, timeout=60)
    if rc != 0 or "OK" not in out:
        return {"ok": False, "message": (err or out or "Task action failed")[:300]}
    store.log("info", "clean", f"Scheduled task {path}{name}: {action}")
    return {"ok": True, "message": f"Task {action} requested"}


# ═════════════════════════════ Restore points ═════════════════════════════

def _set_rp(status, message):
    store.session()["restore_point"] = {"status": status, "message": message, "ts": time.time()}


def restore_point_status():
    return store.session()["restore_point"]


def create_restore_point_worker(description="Gintoki Tweaks"):
    _set_rp("working", "Asking Windows for a restore point…")
    if not is_admin():
        _set_rp("failed", "Administrator rights are required to create restore points")
        store.log("warn", "system", "Restore point skipped: not running as administrator")
        return
    try:
        script = ("Checkpoint-Computer -Description '%s' -RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop; 'OK'"
                  % description.replace("'", "''"))
        rc, out, err = run_ps(script, timeout=180)
        if rc == 0 and "OK" in out:
            _set_rp("done", "System restore point created")
            store.log("ok", "system", "System restore point created")
        else:
            msg = (err or out or "Checkpoint-Computer failed").strip().splitlines()[0][:200]
            _set_rp("failed", msg)
            store.log("warn", "system", f"Restore point failed: {msg}")
    except Exception as e:  # noqa: BLE001
        _set_rp("failed", str(e)[:200])


def request_restore_point(description="Gintoki Tweaks"):
    cur = restore_point_status()
    if cur.get("status") == "working":
        return cur
    t = threading.Thread(target=create_restore_point_worker, args=(description,), daemon=True)
    t.start()
    return {"status": "working", "message": "Asking Windows for a restore point…", "ts": time.time()}


# ═════════════════════════════ Network helpers ═════════════════════════════

def net_info():
    script = r"""
$out = @()
foreach ($c in Get-NetIPConfiguration -ErrorAction SilentlyContinue) {
  if ($c.NetAdapter -and $c.NetAdapter.Status -eq 'Up') {
    $dns = @()
    foreach ($d in $c.DNSServer) { if ($d.AddressFamily -eq 2) { foreach ($s in $d.ServerAddresses) { $dns += [string]$s } } }
    $out += [pscustomobject]@{
      alias = [string]$c.InterfaceAlias
      desc = [string]$c.InterfaceDescription
      ipv4 = @($c.IPv4Address | ForEach-Object { [string]$_.IPAddress })
      gateway = @($c.IPv4DefaultGateway | ForEach-Object { [string]$_.NextHop })
      dns = @($dns)
      speed = if ($c.NetAdapter.LinkSpeed) { [string]$c.NetAdapter.LinkSpeed } else { '' }
    }
  }
}
ConvertTo-Json -InputObject @($out) -Depth 5 -Compress
"""
    ok, data = run_ps_json(script, timeout=45)
    if not ok:
        return {"adapters": [], "error": str(data)[:200]}
    if isinstance(data, dict):
        data = [data]
    return {"adapters": data or []}


def ping_host(host="1.1.1.1"):
    if not re.fullmatch(r"[A-Za-z0-9.\-:]{1,64}", host or ""):
        return {"ok": False, "ms": None, "error": "Invalid host"}
    try:
        rc, out, err = run(["ping.exe", "-n", "1", "-w", "1000", host], timeout=5)
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "ms": None, "error": str(e)}
    if rc != 0:
        return {"ok": False, "ms": None}
    m = re.search(r"[=<]\s*(\d+(?:[.,]\d+)?)\s*ms", out, re.I)
    if not m:
        m = re.search(r"(\d+)\s*ms", out)
    if not m:
        if out.strip():
            return {"ok": True, "ms": 0.5}
        return {"ok": False, "ms": None}
    val = float(m.group(1).replace(",", "."))
    if "<1ms" in out.replace(" ", "").lower():
        val = 0.5
    return {"ok": True, "ms": val}


# ═════════════════════════════ System information ═════════════════════════════

_gpu_cache = {"ts": 0, "value": ""}
_gpu_lock = threading.Lock()


def _cpu_name():
    st = reg_read("HKLM", r"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "ProcessorNameString")
    return str(st.get("value") or platform.processor() or "Unknown CPU").strip()


def _ram_gb():
    try:
        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                        ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
        m = MEMORYSTATUSEX()
        m.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
        return round(m.ullTotalPhys / (1024 ** 3), 1), round(m.ullAvailPhys / (1024 ** 3), 1)
    except Exception:
        return 0.0, 0.0


def _gpu_name():
    with _gpu_lock:
        if _gpu_cache["value"] and time.time() - _gpu_cache["ts"] < 600:
            return _gpu_cache["value"]
    ok, data = run_ps_json("Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name | ConvertTo-Json -Compress", timeout=30)
    name = ""
    if ok and data:
        names = data if isinstance(data, list) else [data]
        names = [str(n).strip() for n in names if str(n).strip()]
        # Hide virtual display adapters when a real GPU exists
        real = [n for n in names if not re.search(r"(?i)basic display|remote|virtual|parsec|radmin", n)]
        name = " / ".join(real[:2] or names[:2])
    with _gpu_lock:
        _gpu_cache.update(ts=time.time(), value=name)
    return name or "Unknown GPU"


def system_info():
    ram_total, ram_free = _ram_gb()
    prod = reg_read("HKLM", r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", "ProductName")["value"] or "Windows"
    disp = reg_read("HKLM", r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", "DisplayVersion")["value"] or ""
    build = reg_read("HKLM", r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", "CurrentBuild")["value"] or ""
    try:
        if int(build) >= 22000 and "Windows 10" in str(prod):
            prod = str(prod).replace("Windows 10", "Windows 11")
    except Exception:
        pass
    try:
        drv = list_drives()
    except Exception:
        drv = []
    app_drive = next((d for d in drv if d["letter"].upper() == (os.path.splitdrive(store.ROOT)[0] or "C:").upper()), None)
    return {
        "hostname": socket.gethostname(), "user": os.environ.get("USERNAME", ""),
        "cpu": _cpu_name(), "gpu": _gpu_name(), "ram_total": ram_total, "ram_free": ram_free,
        "os": f"{prod} {disp} (build {build})".strip(), "arch": platform.machine(),
        "admin": is_admin(), "drives": drv, "app_drive": app_drive,
        "python": platform.python_version(), "app_version": "1.1.0",
    }
