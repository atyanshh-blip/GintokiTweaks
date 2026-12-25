"""Build GintokiTweaks.exe (single-file windowed launcher) with PyInstaller.

Usage (from the project root):
    python -m pip install pyinstaller pillow
    python build/build_exe.py

Output: dist/GintokiTweaks.exe
The exe bundles the web UI (web/) and the tweak catalogues (gintoki/data/).
Runtime data (backups, activity log) is written to a `data` folder next to the
exe, or %LOCALAPPDATA%\\GintokiTweaks\\data when that folder is read-only.
"""
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILD = os.path.join(ROOT, "build")
DIST = os.path.join(ROOT, "dist")
ICON = os.path.join(BUILD, "GintokiTweaks.ico")
VERSION = os.path.join(BUILD, "version_info.txt")


def main():
    os.chdir(ROOT)
    # 1. icon
    subprocess.check_call([sys.executable, os.path.join(BUILD, "make_icon.py")])
    # 2. PyInstaller
    cmd = [
        sys.executable, "-m", "PyInstaller",
        "--noconfirm", "--clean", "--onefile", "--windowed",
        "--name", "GintokiTweaks",
        "--icon", ICON,
        "--version-file", VERSION,
        "--distpath", DIST,
        "--workpath", os.path.join(BUILD, "pyi"),
        "--specpath", BUILD,
        "--add-data", os.path.join(ROOT, "web") + ";web",
        "--add-data", os.path.join(ROOT, "gintoki", "data") + ";gintoki/data",
        "--exclude-module", "PIL",
        "--exclude-module", "numpy",
        "--exclude-module", "tkinter",
        "--exclude-module", "unittest",
        "--exclude-module", "pydoc",
        os.path.join(ROOT, "gintoki.py"),
    ]
    print("Running:", " ".join(cmd))
    subprocess.check_call(cmd)
    exe = os.path.join(DIST, "GintokiTweaks.exe")
    print("Built:", exe, os.path.getsize(exe), "bytes")


if __name__ == "__main__":
    main()
