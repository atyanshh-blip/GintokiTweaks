"""Live system insights for Gintoki Tweaks.

Everything here is real, local and read-only unless a fix is explicitly requested:
  * monitor_snapshot()  - CPU load, memory, uptime and NVIDIA GPU readings (nvidia-smi)
  * latency_scan()      - checks the things that shape how a PC feels in games
  * latency_fix(id)     - applies one of the safe, reversible fixes it offers
  * diagnostics()       - system health checks for the Diagnostics page
  * presets_payload()   - one-click preset profiles built from the tweak catalogue
  * apply_preset(id)    - applies (and reverts what is outside) a preset profile

Windows-only, Python standard library only.
"""
import ctypes
import json
import os
import re
import shutil
import threading
import time

from . import catalog, cleaner, engine, store
from .winutil import fmt_bytes, is_admin, reg_read, reg_write, run, run_ps_json

# ═══════════════════════════════════════════════════════════════════════════
#  Low-level Windows counters
# ═══════════════════════════════════════════════════════════════════════════

class _FILETIME(ctypes.Structure):
    _fields_ = [("lo", ctypes.c_ulong), ("hi", ctypes.c_ulong)]


def _ft(v):
    return (v.hi << 32) | v.lo


def _cpu_times():
    try:
        i, k, u = _FILETIME(), _FILETIME(), _FILETIME()
        k32 = ctypes.windll.kernel32
        if not k32.GetSystemTimes(ctypes.byref(i), ctypes.byref(k), ctypes.byref(u)):
            return None
        return _ft(i), _ft(k), _ft(u)
    except Exception:
        return None


def _cpu_pct(sample_ms=240):
    a = _cpu_times()
    if not a:
        return None
    time.sleep(max(0.05, sample_ms / 1000.0))
    b = _cpu_times()
    if not b:
        return None
    idle = b[0] - a[0]
    total = (b[1] - a[1]) + (b[2] - a[2])  # kernel time includes idle time
    if total <= 0:
        return 0.0
    return round(max(0.0, min(100.0, (1.0 - idle / total) * 100.0)), 1)


class _MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
        ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
        ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]


def _mem_status():
    try:
        m = _MEMORYSTATUSEX()
        m.dwLength = ctypes.sizeof(_MEMORYSTATUSEX)
        ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
        return {
            "ram_total": round(m.ullTotalPhys / (1024 ** 3), 1),
            "ram_free": round(m.ullAvailPhys / (1024 ** 3), 1),
            "ram_pct": int(round((1.0 - m.ullAvailPhys / max(1, m.ullTotalPhys)) * 100.0)),
            "page_total": round(m.ullTotalPageFile / (1024 ** 3), 1),
            "page_free": round(m.ullAvailPageFile / (1024 ** 3), 1),
        }
    except Exception:
        return {"ram_total": 0.0, "ram_free": 0.0, "ram_pct": 0, "page_total": 0.0, "page_free": 0.0}


def _uptime_seconds():
    try:
        k32 = ctypes.windll.kernel32
        k32.GetTickCount64.restype = ctypes.c_ulonglong
        return int(k32.GetTickCount64() // 1000)
    except Exception:
        return 0


def _cpu_base_mhz():
    try:
        r = reg_read("HKLM", r"HARDWARE\DESCRIPTION\System\CentralProcessor\0", "~MHz")
        return int(r.get("value") or 0) if r.get("existed") else 0
    except Exception:
        return 0


# ═══════════════════════════════════════════════════════════════════════════
#  NVIDIA GPU readings (nvidia-smi) — optional, degrades cleanly
# ═══════════════════════════════════════════════════════════════════════════

_SMI_CACHE = {"ts": 0.0, "val": None}
_SMI_LOCK = threading.Lock()
_SMI_FIELDS = [
    "name", "temperature.gpu", "utilization.gpu", "clocks.gr", "clocks.mem",
    "power.draw", "power.limit", "fan.speed", "memory.used", "memory.total",
    "driver_version", "clocks.max.gr", "clocks.max.mem",
]


def _find_nvidia_smi():
    p = shutil.which("nvidia-smi")
    if p:
        return p
    for cand in (r"C:\Windows\System32\nvidia-smi.exe",
                 r"C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe"):
        if os.path.isfile(cand):
            return cand
    return ""


def _smi_num(v):
    v = (v or "").strip()
    if not v or "N/A" in v.upper() or v.lower() in ("unknown", "[not supported]"):
        return None
    m = re.search(r"-?\d+(?:\.\d+)?", v.replace(",", ""))
    if not m:
        return None
    f = float(m.group(0))
    return round(f, 1) if f != int(f) else int(f)


def nvidia_smi(force=False):
    """Return live GPU readings from nvidia-smi, or {'available': False, 'reason': ...}."""
    with _SMI_LOCK:
        fresh = _SMI_CACHE["val"] is not None and (time.time() - _SMI_CACHE["ts"] < 1.6)
        if fresh and not force:
            return _SMI_CACHE["val"]
    smi = _find_nvidia_smi()
    if not smi:
        out = {"available": False, "reason": "No NVIDIA driver tools (nvidia-smi) found on this PC."}
    else:
        rc, so, se = run([smi, "--query-gpu=" + ",".join(_SMI_FIELDS),
                          "--format=csv,noheader,nounits"], timeout=5)
        if rc != 0 or not so.strip():
            out = {"available": False, "reason": (se or "nvidia-smi returned no data").strip()[:160]}
        else:
            line = so.strip().splitlines()[0]
            parts = [x.strip() for x in line.split(",")]
            if len(parts) < len(_SMI_FIELDS):
                out = {"available": False, "reason": "Unexpected nvidia-smi output."}
            else:
                d = dict(zip(_SMI_FIELDS, parts))
                out = {
                    "available": True, "name": d["name"],
                    "temp": _smi_num(d["temperature.gpu"]),
                    "util": _smi_num(d["utilization.gpu"]),
                    "core_clock": _smi_num(d["clocks.gr"]),
                    "mem_clock": _smi_num(d["clocks.mem"]),
                    "power": _smi_num(d["power.draw"]),
                    "power_limit": _smi_num(d["power.limit"]),
                    "fan": _smi_num(d["fan.speed"]),
                    "mem_used": _smi_num(d["memory.used"]),
                    "mem_total": _smi_num(d["memory.total"]),
                    "driver": d["driver_version"],
                    "core_max": _smi_num(d["clocks.max.gr"]),
                    "mem_max": _smi_num(d["clocks.max.mem"]),
                }
    with _SMI_LOCK:
        _SMI_CACHE["val"] = out
        _SMI_CACHE["ts"] = time.time()
    return out


def monitor_snapshot():
    cpu = _cpu_pct()
    mem = _mem_status()
    gpu = nvidia_smi()
    return {
        "ok": True, "ts": time.time(),
        "cpu_pct": cpu, "cpu_cores": os.cpu_count() or 0,
        "cpu_base_mhz": _cpu_base_mhz(),
        "uptime": _uptime_seconds(),
        "gpu": gpu, **mem,
    }


# ═══════════════════════════════════════════════════════════════════════════
#  Display modes (ctypes user32) — used by the Latency Analyzer
# ═══════════════════════════════════════════════════════════════════════════

class _DEVMODEW(ctypes.Structure):
    _fields_ = [
        ("dmDeviceName", ctypes.c_wchar * 32),
        ("dmSpecVersion", ctypes.c_ushort), ("dmDriverVersion", ctypes.c_ushort),
        ("dmSize", ctypes.c_ushort), ("dmDriverExtra", ctypes.c_ushort),
        ("dmFields", ctypes.c_ulong),
        ("dmPositionX", ctypes.c_long), ("dmPositionY", ctypes.c_long),
        ("dmDisplayOrientation", ctypes.c_ulong), ("dmDisplayFixedOutput", ctypes.c_ulong),
        ("dmColor", ctypes.c_short), ("dmDuplex", ctypes.c_short),
        ("dmYResolution", ctypes.c_short), ("dmTTOption", ctypes.c_short),
        ("dmCollate", ctypes.c_short), ("dmFormName", ctypes.c_wchar * 32),
        ("dmLogPixels", ctypes.c_ushort),
        ("dmBitsPerPel", ctypes.c_ulong), ("dmPelsWidth", ctypes.c_ulong),
        ("dmPelsHeight", ctypes.c_ulong), ("dmDisplayFlags", ctypes.c_ulong),
        ("dmDisplayFrequency", ctypes.c_ulong), ("dmICMMethod", ctypes.c_ulong),
        ("dmICMIntent", ctypes.c_ulong), ("dmMediaType", ctypes.c_ulong),
        ("dmDitherType", ctypes.c_ulong), ("dmReserved1", ctypes.c_ulong),
        ("dmReserved2", ctypes.c_ulong), ("dmPanningWidth", ctypes.c_ulong),
        ("dmPanningHeight", ctypes.c_ulong),
    ]


def _new_devmode():
    dm = _DEVMODEW()
    dm.dmSize = ctypes.sizeof(_DEVMODEW)
    return dm


def _enum_current_display():
    u32 = ctypes.windll.user32
    cur = _new_devmode()
    if not u32.EnumDisplaySettingsW(None, -1, ctypes.byref(cur)):
        return None, None
    best = None
    i = 0
    while i < 400:
        dm = _new_devmode()
        if not u32.EnumDisplaySettingsW(None, i, ctypes.byref(dm)):
            break
        i += 1
        if dm.dmPelsWidth != cur.dmPelsWidth or dm.dmPelsHeight != cur.dmPelsHeight:
            continue
        if dm.dmBitsPerPel != cur.dmBitsPerPel:
            continue
        if dm.dmDisplayFrequency < 30:
            continue
        if best is None or dm.dmDisplayFrequency > best.dmDisplayFrequency:
            best = dm
    return cur, best


def _refresh_info():
    try:
        cur, best = _enum_current_display()
        if cur is None:
            return None
        return {
            "hz": int(cur.dmDisplayFrequency), "width": int(cur.dmPelsWidth),
            "height": int(cur.dmPelsHeight), "bits": int(cur.dmBitsPerPel),
            "max_hz": int(best.dmDisplayFrequency) if best is not None else int(cur.dmDisplayFrequency),
        }
    except Exception:
        return None


def _refresh_fix():
    cur, best = _enum_current_display()
    if cur is None or best is None:
        return False, "Could not enumerate the display modes for this monitor."
    if best.dmDisplayFrequency <= cur.dmDisplayFrequency:
        return True, f"Display is already at its highest supported refresh rate ({cur.dmDisplayFrequency} Hz)."
    u32 = ctypes.windll.user32
    test = u32.ChangeDisplaySettingsExW(None, ctypes.byref(best), None, 0x00000002, None)  # CDS_TEST
    if test != 0:
        return False, f"Windows rejected {best.dmDisplayFrequency} Hz for this display (code {test})."
    rc = u32.ChangeDisplaySettingsExW(None, ctypes.byref(best), None, 0x00000001, None)  # CDS_UPDATEREGISTRY
    if rc != 0:
        rc = u32.ChangeDisplaySettingsExW(None, ctypes.byref(best), None, 0, None)
    if rc != 0:
        return False, f"Windows could not switch to {best.dmDisplayFrequency} Hz (code {rc})."
    return True, f"Display switched from {cur.dmDisplayFrequency} Hz to {best.dmDisplayFrequency} Hz at {best.dmPelsWidth} x {best.dmPelsHeight}."


# ═══════════════════════════════════════════════════════════════════════════
#  Latency Analyzer
# ═══════════════════════════════════════════════════════════════════════════

_HIGH_PERF = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
_ULTIMATE = "e9a42b02-d5df-448d-aa00-03f14749eb61"

_MEM_CACHE = {"ts": 0.0, "val": None}


def _power_plan():
    rc, out, err = run(["powercfg", "/getactivescheme"], timeout=8)
    if rc != 0:
        return None
    m = re.search(r"([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})", out)
    if not m:
        return None
    guid = m.group(1).lower()
    nm = re.search(r"\(([^()]+)\)\s*$", out)
    name = nm.group(1).strip() if nm else "Power plan"
    return {"guid": guid, "name": name}


def _mem_modules():
    if _MEM_CACHE["val"] is not None and time.time() - _MEM_CACHE["ts"] < 300:
        return _MEM_CACHE["val"]
    ok, data = run_ps_json(
        "Get-CimInstance Win32_PhysicalMemory | Select-Object ConfiguredClockSpeed,Speed,Capacity | ConvertTo-Json -Compress",
        timeout=25)
    mods = None
    if ok and data:
        arr = data if isinstance(data, list) else [data]
        try:
            mods = [{"configured": int(m.get("ConfiguredClockSpeed") or 0),
                     "rated": int(m.get("Speed") or 0),
                     "capacity": int(m.get("Capacity") or 0)} for m in arr]
        except Exception:
            mods = None
    _MEM_CACHE["val"] = mods
    _MEM_CACHE["ts"] = time.time()
    return mods


def _reg_int(hive, path, name):
    try:
        r = reg_read(hive, path, name)
        if not r.get("existed"):
            return None
        return int(r.get("value"))
    except Exception:
        return None


def latency_scan():
    findings = []
    passed = []

    # 1. Power plan -----------------------------------------------------------
    pp = _power_plan()
    if pp:
        if pp["guid"] in (_HIGH_PERF, _ULTIMATE):
            passed.append("Power plan")
        else:
            findings.append({
                "key": "powerplan", "tier": "gold", "title": "Active power plan is balancing clocks",
                "value": f"{pp['name']} · {pp['guid'][:8]}…",
                "verdict": "Windows is running a power plan that can lower CPU clocks and park cores to save power. "
                           "Switching to High Performance keeps clocks ready under load — the single easiest change on this list.",
                "fix": {"id": "powerplan", "label": "Switch to High Performance"},
            })

    # 2. Game Mode ------------------------------------------------------------
    gm = _reg_int("HKCU", r"Software\Microsoft\GameBar", "AutoGameModeEnabled")
    if gm == 0:
        findings.append({
            "key": "gamemode", "tier": "gold", "title": "Game Mode is turned off",
            "value": "AutoGameModeEnabled = 0",
            "verdict": "Game Mode tells Windows to keep background work from stealing CPU and GPU time while you play. "
                       "It is on by default on Windows 11 — something switched it off.",
            "fix": {"id": "gamemode", "label": "Enable Game Mode"},
        })
    else:
        passed.append("Game Mode")

    # 3. Hardware-accelerated GPU scheduling ----------------------------------
    hags = _reg_int("HKLM", r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers", "HwSchMode")
    if hags == 2:
        passed.append("GPU scheduling (HAGS)")
    else:
        findings.append({
            "key": "hags", "tier": "gold", "title": "Hardware-accelerated GPU scheduling is off",
            "value": "HwSchMode = 1" if hags == 1 else "HwSchMode not set (off)",
            "verdict": "HAGS lets the GPU manage its own memory scheduling instead of leaving it to the CPU. "
                       "It lowers latency in supported games; a restart is needed after switching it on. "
                       "Some laptop GPU and driver combinations do not support it — Windows simply ignores the flag there.",
            "fix": {"id": "hags", "label": "Enable GPU scheduling"},
        })

    # 3b. Game DVR background capture -----------------------------------------
    gdvr = _reg_int("HKCU", r"System\GameConfigStore", "GameDVR_Enabled")
    gcap = _reg_int("HKCU", r"Software\Microsoft\Windows\CurrentVersion\GameDVR", "AppCaptureEnabled")
    if gdvr == 1 or gcap == 1:
        vals = []
        if gdvr == 1:
            vals.append("GameDVR_Enabled = 1")
        if gcap == 1:
            vals.append("AppCaptureEnabled = 1")
        findings.append({
            "key": "gamedvr", "tier": "gold", "title": "Game DVR background recording is on",
            "value": " · ".join(vals),
            "verdict": "Game DVR keeps a capture hook loaded in the background so it can record your last few "
                       "minutes of play. That hook costs GPU time and memory in every game, even when you never "
                       "use the recordings feature.",
            "fix": {"id": "gamedvr", "label": "Disable Game DVR capture"},
        })
    else:
        passed.append("Game DVR")

    # 3c. Mouse acceleration (Enhance Pointer Precision) ----------------------
    ms = reg_read("HKCU", r"Control Panel\Mouse", "MouseSpeed")
    m1 = reg_read("HKCU", r"Control Panel\Mouse", "MouseThreshold1")
    m2 = reg_read("HKCU", r"Control Panel\Mouse", "MouseThreshold2")
    sv = str(ms.get("value")).strip() if ms.get("existed") else "0"
    t1 = str(m1.get("value")).strip() if m1.get("existed") else "0"
    t2 = str(m2.get("value")).strip() if m2.get("existed") else "0"
    if sv == "1" or t1 not in ("", "0") or t2 not in ("", "0"):
        findings.append({
            "key": "mouseaccel", "tier": "gold", "title": "Mouse acceleration is turned on",
            "value": f"Enhance Pointer Precision · MouseSpeed = {sv or '1'}",
            "verdict": "Windows is scaling how far the cursor moves with how fast you move the mouse, so the same "
                       "hand movement lands somewhere different at different speeds. That makes aim inconsistent "
                       "in shooters. Turning it off gives raw one-to-one input.",
            "fix": {"id": "mouseaccel", "label": "Disable mouse acceleration"},
        })
    else:
        passed.append("Mouse acceleration")

    # 3d. Memory Integrity (HVCI) ---------------------------------------------
    hvci = _reg_int("HKLM", r"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity", "Enabled")
    if hvci == 1:
        findings.append({
            "key": "hvci", "tier": "gold", "title": "Memory Integrity (HVCI) is enabled",
            "value": "Hypervisor-enforced code integrity = On",
            "verdict": "Memory Integrity runs the Windows kernel inside a virtual machine to block driver-based "
                       "attacks. It is a real security feature, but that extra virtualization layer adds overhead "
                       "to every kernel call and can cost a few percent in some games. Turning it off is a "
                       "security trade-off — only do it if you understand the risk.",
            "fix": {"id": "hvci", "label": "Turn off Memory Integrity"},
        })
    elif hvci == 0:
        passed.append("Memory Integrity (HVCI)")

    # 4. Network throttling ---------------------------------------------------
    nt = _reg_int("HKLM", r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile", "NetworkThrottlingIndex")
    if nt in (4294967295, -1):
        passed.append("Network throttling")
    else:
        findings.append({
            "key": "throttle", "tier": "gold", "title": "Windows is throttling network traffic",
            "value": f"NetworkThrottlingIndex = {nt if nt is not None else '10 (default)'}",
            "verdict": "The default multimedia throttling limits how many packets Windows processes per millisecond during "
                       "multimedia activity, which can add jitter to online games. Disabling it removes the cap.",
            "fix": {"id": "networkthrottle", "label": "Disable network throttling"},
        })

    # 5. Monitor refresh rate -------------------------------------------------
    ri = _refresh_info()
    if ri:
        if ri["max_hz"] > ri["hz"]:
            findings.append({
                "key": "refresh", "tier": "red", "title": "Monitor refresh rate",
                "value": f"running {ri['hz']} Hz · panel supports {ri['max_hz']} Hz at {ri['width']} x {ri['height']}",
                "verdict": f"This display can redraw {ri['max_hz']} times a second, but Windows is asking for {ri['hz']} — "
                           "the most common misconfiguration on high-refresh monitors, and the one thing here software can fix outright.",
                "fix": {"id": "refresh", "label": f"Switch to {ri['max_hz']} Hz"},
            })
        else:
            passed.append(f"Monitor refresh rate ({ri['hz']} Hz)")

    # 6. Memory speed vs rated ------------------------------------------------
    mods = _mem_modules()
    if mods:
        conf = [m["configured"] for m in mods if m["configured"] > 0]
        rated = [m["rated"] for m in mods if m["rated"] > 0]
        if conf and rated:
            c, r = min(conf), max(rated)
            if c < r:
                findings.append({
                    "key": "ram", "tier": "gold", "title": "Memory speed vs. what you paid for",
                    "value": f"running {c:,} MT/s · rated {r:,} MT/s",
                    "verdict": "These modules are rated for more than they are running at because the XMP/EXPO profile is "
                               "off in the BIOS — no Windows setting can change this. Enabling it there is free performance.",
                })
            else:
                passed.append(f"Memory speed ({c:,} MT/s)")

    # 7. TRIM -----------------------------------------------------------------
    rc, out, _ = run(["fsutil", "behavior", "query", "DisableDeleteNotify"], timeout=8)
    if rc == 0:
        m = re.search(r"DisableDeleteNotify\s*=\s*(\d)", out)
        if m:
            if m.group(1) == "0":
                passed.append("TRIM")
            else:
                findings.append({
                    "key": "trim", "tier": "gold", "title": "TRIM is disabled for SSDs",
                    "value": "DisableDeleteNotify = 1",
                    "verdict": "Without TRIM, an SSD does not know which blocks are free, so writes get slower over time "
                               "and the drive does more background work. Re-enabling it is safe.",
                    "fix": {"id": "trim", "label": "Enable TRIM"},
                })

    # 8. System drive space ---------------------------------------------------
    try:
        drives = cleaner.list_drives()
        sysdrive = next((d for d in drives if d["letter"].upper() == "C:"), drives[0] if drives else None)
        if sysdrive:
            if sysdrive["pct"] >= 90:
                findings.append({
                    "key": "storage", "tier": "gold", "title": "System drive is almost full",
                    "value": f"{sysdrive['pct']}% used · {sysdrive['free_text']} free of {sysdrive['total_text']}",
                    "verdict": "Less than 10% free space slows updates, the page file and game installs, and can cause "
                               "stutter when Windows runs out of room for its caches. CleanPC can free temporary files.",
                    "go": {"label": "Open CleanPC", "to": "/clean"},
                })
            else:
                passed.append("System drive space")
    except Exception:
        pass

    # 9. Page file ------------------------------------------------------------
    try:
        pf = reg_read("HKLM", r"SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management", "PagingFiles")
        val = pf.get("value") if pf.get("existed") else None
        configured = bool(val) and any(str(x).strip() for x in (val if isinstance(val, list) else [val]))
        if configured:
            passed.append("Page file")
        else:
            findings.append({
                "key": "pagefile", "tier": "gold", "title": "Page file is disabled",
                "value": "No paging file configured",
                "verdict": "With no page file, Windows cannot move cold memory to disk. Apps and games can crash "
                           "when physical RAM fills up, even on machines with plenty of memory.",
            })
    except Exception:
        pass

    # 10. Boot clock (useplatformclock) — requires reading the BCD -------------
    rc, out, _ = run(["bcdedit", "/enum", "{current}"], timeout=8)
    if rc == 0:
        m = re.search(r"useplatformclock\s+(\w+)", out, re.I)
        if m and m.group(1).lower() in ("yes", "true", "on", "1"):
            findings.append({
                "key": "clock", "tier": "red", "title": "System clock is using the slow timer",
                "value": "boot flag: useplatformclock = Yes",
                "verdict": "A boot flag — usually left by a tweaking guide — points the clock at HPET, an old motherboard "
                           "timer, and each read now costs far more than the Windows default. Removing it is not an "
                           "overclock: it restores the Windows default.",
                "fix": {"id": "bcd-hpet", "label": "Remove useplatformclock"},
            })
        elif m:
            passed.append("System clock (HPET timer)")

    findings.sort(key=lambda f: 0 if f["tier"] == "red" else 1)
    return {
        "ok": True, "ts": time.time(), "findings": findings, "passed": passed,
        "summary": {
            "red": sum(1 for f in findings if f["tier"] == "red"),
            "gold": sum(1 for f in findings if f["tier"] == "gold"),
            "passed": len(passed),
        },
    }


def _need_admin():
    return "Administrator rights are required for this fix — relaunch Gintoki Tweaks as administrator and try again."


def latency_fix(fix_id):
    """Apply one of the Latency Analyzer's fixes. Returns {'ok', 'message'}."""
    fix_id = str(fix_id or "")
    if fix_id == "powerplan":
        rc, out, err = run(["powercfg", "/setactive", _HIGH_PERF], timeout=10)
        if rc == 0:
            store.log("ok", "latency", "Latency Analyzer: switched power plan to High Performance")
            return {"ok": True, "message": "High Performance power plan is now active."}
        return {"ok": False, "message": (err or out or "powercfg could not switch the power plan.")[:200]}

    if fix_id == "gamemode":
        try:
            reg_write("HKCU", r"Software\Microsoft\GameBar", "AutoGameModeEnabled", 1, "dword")
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "message": str(e)[:200]}
        store.log("ok", "latency", "Latency Analyzer: enabled Game Mode")
        return {"ok": True, "message": "Game Mode enabled."}

    if fix_id == "hags":
        if not is_admin():
            return {"ok": False, "message": _need_admin()}
        try:
            reg_write("HKLM", r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers", "HwSchMode", 2, "dword")
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "message": str(e)[:200]}
        store.log("ok", "latency", "Latency Analyzer: enabled hardware-accelerated GPU scheduling")
        return {"ok": True, "message": "Hardware-accelerated GPU scheduling enabled — restart Windows to apply."}

    if fix_id == "gamedvr":
        try:
            reg_write("HKCU", r"System\GameConfigStore", "GameDVR_Enabled", 0, "dword")
            reg_write("HKCU", r"Software\Microsoft\Windows\CurrentVersion\GameDVR", "AppCaptureEnabled", 0, "dword")
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "message": str(e)[:200]}
        store.log("ok", "latency", "Latency Analyzer: disabled Game DVR background capture")
        return {"ok": True, "message": "Game DVR background recording disabled."}

    if fix_id == "mouseaccel":
        try:
            reg_write("HKCU", r"Control Panel\Mouse", "MouseSpeed", "0", "sz")
            reg_write("HKCU", r"Control Panel\Mouse", "MouseThreshold1", "0", "sz")
            reg_write("HKCU", r"Control Panel\Mouse", "MouseThreshold2", "0", "sz")
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "message": str(e)[:200]}
        store.log("ok", "latency", "Latency Analyzer: disabled mouse acceleration")
        return {"ok": True, "message": "Mouse acceleration disabled — sign out if an app keeps the old curve."}

    if fix_id == "hvci":
        if not is_admin():
            return {"ok": False, "message": _need_admin()}
        try:
            reg_write("HKLM", r"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity",
                      "Enabled", 0, "dword")
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "message": str(e)[:200]}
        store.log("ok", "latency", "Latency Analyzer: turned off Memory Integrity (HVCI) — restart required")
        return {"ok": True, "message": "Memory Integrity turned off — restart Windows to apply."}

    if fix_id == "networkthrottle":
        if not is_admin():
            return {"ok": False, "message": _need_admin()}
        try:
            reg_write("HKLM", r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile",
                      "NetworkThrottlingIndex", 0xFFFFFFFF, "dword")
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "message": str(e)[:200]}
        store.log("ok", "latency", "Latency Analyzer: disabled network throttling")
        return {"ok": True, "message": "Network throttling disabled."}

    if fix_id == "refresh":
        ok, msg = _refresh_fix()
        store.log("ok" if ok else "warn", "latency", f"Latency Analyzer: {msg}")
        return {"ok": ok, "message": msg}

    if fix_id == "trim":
        if not is_admin():
            return {"ok": False, "message": _need_admin()}
        rc, out, err = run(["fsutil", "behavior", "set", "DisableDeleteNotify", "0"], timeout=10)
        if rc == 0:
            store.log("ok", "latency", "Latency Analyzer: enabled TRIM")
            return {"ok": True, "message": "TRIM enabled for SSDs."}
        return {"ok": False, "message": (err or out or "fsutil could not change the setting.")[:200]}

    if fix_id == "bcd-hpet":
        if not is_admin():
            return {"ok": False, "message": _need_admin()}
        rc, out, err = run(["bcdedit", "/deletevalue", "{current}", "useplatformclock"], timeout=10)
        if rc == 0:
            store.log("ok", "latency", "Latency Analyzer: removed useplatformclock")
            return {"ok": True, "message": "Removed useplatformclock — takes effect at the next restart."}
        return {"ok": False, "message": (err or out or "bcdedit could not remove the flag.")[:200]}

    return {"ok": False, "message": "Unknown fix"}


# ═══════════════════════════════════════════════════════════════════════════
#  Diagnostics
# ═══════════════════════════════════════════════════════════════════════════

def diagnostics():
    sysinfo = cleaner.system_info()
    rp = cleaner.restore_point_status()
    backups = store.all_backups()
    checks = []

    def add(key, label, status, detail, action=None):
        d = {"key": key, "label": label, "status": status, "detail": detail}
        if action:
            d["action"] = action
        checks.append(d)

    admin_tweaks = sum(1 for a in catalog.APPS.values() for t in a["tweaks"] if t.get("admin"))
    total_tweaks = sum(len(a["tweaks"]) for a in catalog.APPS.values())
    if sysinfo["admin"]:
        add("admin", "Access level", "ok", "Administrator mode — services, power, DNS, scheduled tasks and restore points are all available.")
    else:
        add("admin", "Access level", "warn",
            f"Limited mode — {admin_tweaks} of {total_tweaks} tweaks need administrator rights. User-level tweaks work now.",
            {"label": "Relaunch as administrator", "act": "elevate"})

    st = rp.get("status") or "idle"
    if st == "done":
        add("restore_point", "System restore point", "ok", (rp.get("message") or "Restore point created") + ".")
    elif st == "working":
        add("restore_point", "System restore point", "info", "Windows is creating a restore point in the background…")
    elif st == "failed":
        add("restore_point", "System restore point", "warn", f"Not created — {rp.get('message') or 'System Protection may be off.'}",
            {"label": "Try again", "act": "rp"})
    else:
        add("restore_point", "System restore point", "warn",
            "No restore point has been requested yet. One is created automatically before the first change in administrator mode.",
            {"label": "Create restore point", "act": "rp"})

    applied_total = sum(1 for b in backups.values() if b.get("applied"))
    if applied_total:
        add("backups", "Tweak backups", "ok",
            f"{applied_total} applied tweak{'s' if applied_total != 1 else ''} backed up — every change can be reverted individually or with Restore Defaults.")
    else:
        add("backups", "Tweak backups", "info", "No tweaks are applied right now. The backup store is empty and ready.")

    drives = sysinfo.get("drives") or []
    sysdrive = next((d for d in drives if d["letter"].upper() == "C:"), sysinfo.get("app_drive") or (drives[0] if drives else None))
    if sysdrive:
        if sysdrive["pct"] >= 92:
            lvl = "error"
        elif sysdrive["pct"] >= 85:
            lvl = "warn"
        else:
            lvl = "ok"
        add("disk", "System drive space", lvl,
            f"{sysdrive['letter']} is {sysdrive['pct']}% full — {sysdrive['free_text']} free of {sysdrive['total_text']}."
            + (" Clean temporary files to keep Windows responsive." if lvl != "ok" else ""),
            ({"label": "Open CleanPC", "go": "/clean"} if lvl != "ok" else None))

    ram_free = sysinfo.get("ram_free") or 0
    ram_total = sysinfo.get("ram_total") or 0
    if ram_free and ram_free < 1.2:
        add("memory", "Available memory", "warn",
            f"Only {ram_free} GB of {ram_total} GB is free — close background apps or trim startup entries.",
            {"label": "Open Startup Manager", "go": "/clean/startup"})
    else:
        add("memory", "Available memory", "ok", f"{ram_free} GB of {ram_total} GB free.")

    add("engine", "Local engine", "ok",
        f"Gintoki Tweaks v{sysinfo.get('app_version', '1.0.0')} · Python {sysinfo.get('python', '')} · {sysinfo.get('hostname', '')}")

    counts = {"ok": 0, "info": 0, "warn": 0, "error": 0}
    for c in checks:
        counts[c["status"]] = counts.get(c["status"], 0) + 1
    return {"ok": True, "ts": time.time(), "checks": checks, "summary": counts,
            "applied_total": applied_total, "logs_count": len(store.get_logs(800))}


# ═══════════════════════════════════════════════════════════════════════════
#  Preset profiles (PC Tweaks)
# ═══════════════════════════════════════════════════════════════════════════

def _pc_preset_defs():
    pc = catalog.APPS["pc"]["tweaks"]

    def ids(cats=None):
        return [t["id"] for t in pc if t.get("rec") and t.get("risk") == "low"
                and not t.get("oneshot") and (cats is None or t["cat"] in cats)]

    return [
        {"id": "max-fps", "name": "Max FPS", "icon": "gamepad",
         "tagline": "Low-risk performance and gaming tweaks for smoother frame rates and less overhead.",
         "ids": ids(("performance", "gaming"))},
        {"id": "low-latency", "name": "Low Latency", "icon": "timer",
         "tagline": "Input, scheduler and network tweaks for competitive play and a snappier feel.",
         "ids": ids(("gaming", "network"))},
        {"id": "privacy-first", "name": "Privacy First", "icon": "eyeoff",
         "tagline": "Block telemetry, tracking and background data collection.",
         "ids": ids(("privacy", "debloat"))},
        {"id": "full-recommended", "name": "Full Recommended", "icon": "zap",
         "tagline": "Every recommended low-risk PC tweak across all seven categories.",
         "ids": ids(None)},
    ]


def presets_payload():
    out = []
    for p in _pc_preset_defs():
        out.append({**p, "count": len(p["ids"]), "special": None})
    out.append({"id": "windows-defaults", "name": "Windows Defaults", "icon": "rotate",
                "tagline": "Revert every applied PC tweak back to the values Windows shipped with.",
                "ids": [], "count": 0, "special": "restore"})
    return {"ok": True, "presets": out, "total": len(catalog.APPS["pc"]["tweaks"])}


def apply_preset(preset_id):
    preset_id = str(preset_id or "")
    pc = catalog.APPS["pc"]["tweaks"]
    if preset_id == "windows-defaults":
        res = engine.restore_app("pc", pc)
        store.log("info", "pc", f"Preset Windows Defaults: {res['reverted']} tweak{'s' if res['reverted'] != 1 else ''} reverted")
        return {"ok": True, "id": preset_id, "applied": 0, "reverted": res["reverted"],
                "skipped": [], "failed": res.get("failed", [])}
    p = next((x for x in _pc_preset_defs() if x["id"] == preset_id), None)
    if not p:
        return {"ok": False, "error": "Unknown preset"}
    tmap = catalog.tweak_map("pc")
    backups = store.all_backups("pc")
    applied_now = {k.split(":", 1)[1]: (v.get("ts") or 0) for k, v in backups.items() if v.get("applied")}
    want = set(p["ids"])
    applied_n = reverted_n = 0
    skipped, failed = [], []

    # Revert applied tweaks that are outside the profile first (newest first).
    for tid in sorted([t for t in applied_now if t not in want], key=lambda x: applied_now[x], reverse=True):
        tw = tmap.get(tid)
        if not tw:
            continue
        r = engine.revert_tweak("pc", tw)
        if r.get("ok"):
            reverted_n += 1
        else:
            failed.append(f"{tw['name']}: {r.get('message', 'Could not revert')}")

    # Apply what the profile needs.
    for tid in p["ids"]:
        if tid in applied_now:
            continue
        tw = tmap.get(tid)
        if not tw:
            continue
        r = engine.apply_tweak("pc", tw)
        if r.get("ok"):
            applied_n += 1
        elif tw.get("admin") and not is_admin():
            skipped.append(tw["name"])
        else:
            failed.append(f"{tw['name']}: {r.get('message', 'Failed')}")

    if failed:
        lvl = "warn"
    else:
        lvl = "ok"
    msg = f"Preset {p['name']}: {applied_n} applied, {reverted_n} reverted"
    if skipped:
        msg += f", {len(skipped)} skipped (admin)"
    store.log(lvl, "pc", msg)
    return {"ok": True, "id": preset_id, "name": p["name"], "applied": applied_n,
            "reverted": reverted_n, "skipped": skipped, "failed": failed, "total": len(p["ids"])}
