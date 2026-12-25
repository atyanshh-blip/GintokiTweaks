#!/usr/bin/env python
"""Gintoki Tweaks launcher.

Starts the local backend server and opens the UI in a dedicated Edge app window
(falls back to the default browser when Edge is not installed).
"""
import argparse
import ctypes
import os
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from gintoki import server as srvmod  # noqa: E402
from gintoki.backend import cleaner, store  # noqa: E402
from gintoki.backend.winutil import is_admin  # noqa: E402

DETACHED_PROCESS = 0x00000008


def _pythonw():
    exe = sys.executable
    cand = os.path.join(os.path.dirname(exe), "pythonw.exe")
    return cand if os.path.exists(cand) else exe


def _relaunch_elevated():
    """Ask Windows (UAC) to re-launch elevated. Returns True if a new process was started."""
    if "--elevated" in sys.argv:
        return False
    try:
        args = [a for a in sys.argv[1:] if a not in ("--elevated", "--no-elevate")]
        args.append("--elevated")
        params = " ".join('"%s"' % a if " " in a else a for a in args)
        if getattr(sys, "frozen", False):
            # PyInstaller build: sys.executable is GintokiTweaks.exe itself
            rc = ctypes.windll.shell32.ShellExecuteW(None, "runas", sys.executable, params,
                                                     os.path.dirname(sys.executable), 1)
        else:
            rc = ctypes.windll.shell32.ShellExecuteW(None, "runas", _pythonw(),
                                                     '"%s" %s' % (os.path.abspath(__file__), params), ROOT, 1)
        return int(rc) > 32
    except Exception:
        return False


def _find_edge():
    for p in (r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"):
        if os.path.isfile(p):
            return p
    return None


def open_window(url):
    edge = _find_edge()
    if not edge:
        webbrowser.open(url)
        return
    profile = os.path.join(os.environ.get("LOCALAPPDATA", tempfile.gettempdir()), "GintokiTweaks", "EdgeProfile")
    args = [
        edge, f"--app={url}", "--window-size=1500,960", "--window-position=90,40",
        f"--user-data-dir={profile}", "--no-first-run", "--no-default-browser-check",
        "--disable-features=msEdgeFirstRunExperience,msEdgeSidebarV2", "--disable-extensions",
        "--disable-background-mode",
    ]
    try:
        subprocess.Popen(args, close_fds=True)
    except Exception:
        webbrowser.open(url)


def monitor(srv):
    """Exit when the UI window has gone away (no API heartbeat)."""
    start = time.time()
    while True:
        time.sleep(5)
        now = time.time()
        if not srv.first_seen:
            if now - start > 300:
                os._exit(0)
        elif now - srv.last_seen > 110:
            os._exit(0)


def main():
    ap = argparse.ArgumentParser(description="Gintoki Tweaks")
    ap.add_argument("--server", action="store_true", help="run headless for testing (prints URL)")
    ap.add_argument("--no-elevate", action="store_true", help="do not ask for administrator rights")
    ap.add_argument("--elevated", action="store_true", help=argparse.SUPPRESS)
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--url-file", default="", help="write the launch URL to this file (for automation)")
    args = ap.parse_args()

    if not args.server and not args.no_elevate and not is_admin():
        if _relaunch_elevated():
            return

    store.load_logs_from_disk()
    port = args.port or srvmod.pick_port(47821)
    try:
        srv = srvmod.make_server(port)
    except OSError:
        srv = srvmod.make_server(0)
    port = srv.server_address[1]
    url = f"http://127.0.0.1:{port}/?token={srv.token}"
    store.log("info", "system", "Gintoki Tweaks started" + ("" if is_admin() else " (limited mode — not elevated)"))
    threading.Thread(target=cleaner.system_info, daemon=True).start()

    if args.url_file:
        try:
            with open(args.url_file, "w", encoding="utf-8") as f:
                f.write("URL=" + url + "\n")
        except OSError:
            pass
    if sys.stdout is not None:
        try:
            print(f"URL={url}", flush=True)
        except Exception:
            pass
    if not args.server and not args.no_browser:
        open_window(url)
        threading.Thread(target=monitor, args=(srv,), daemon=True).start()
    try:
        srv.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
