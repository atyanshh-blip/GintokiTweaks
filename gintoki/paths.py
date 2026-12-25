"""Filesystem locations that work both from source and inside a PyInstaller exe.

When frozen (GintokiTweaks.exe):
  * bundled read-only resources (web UI, tweak catalogues) live in sys._MEIPASS
  * persistent runtime data (backups.json, activity.jsonl) lives in a writable
    `data` folder next to the exe, falling back to %LOCALAPPDATA%\\GintokiTweaks\\data
When running from source everything stays inside the project folder.
"""
import os
import sys

FROZEN = bool(getattr(sys, "frozen", False))


def _bundle_root():
    if FROZEN:
        return getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(sys.executable)))
    return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


BUNDLE_ROOT = _bundle_root()
APP_ROOT = os.path.dirname(os.path.abspath(sys.executable)) if FROZEN else BUNDLE_ROOT
WEB_DIR = os.path.join(BUNDLE_ROOT, "web")
CATALOG_DATA = os.path.join(BUNDLE_ROOT, "gintoki", "data")


def _writable(folder):
    try:
        os.makedirs(folder, exist_ok=True)
        probe = os.path.join(folder, ".gintoki_write_test")
        with open(probe, "w", encoding="utf-8") as f:
            f.write("ok")
        os.remove(probe)
        return True
    except OSError:
        return False


def _data_dir():
    candidates = []
    if FROZEN:
        candidates.append(os.path.join(APP_ROOT, "data"))
    else:
        candidates.append(os.path.join(BUNDLE_ROOT, "data"))
    candidates.append(os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"), "GintokiTweaks", "data"))
    for c in candidates:
        if _writable(c):
            return c
    fallback = candidates[-1]
    try:
        os.makedirs(fallback, exist_ok=True)
    except OSError:
        pass
    return fallback


DATA_DIR = _data_dir()
