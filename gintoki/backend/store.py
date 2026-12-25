"""Persistent state for Gintoki Tweaks: backups, activity log, misc settings."""
import json
import os
import threading
import time

from .. import paths

ROOT = paths.APP_ROOT
DATA_DIR = paths.DATA_DIR
os.makedirs(DATA_DIR, exist_ok=True)

_LOCK = threading.RLock()
BACKUP_FILE = os.path.join(DATA_DIR, "backups.json")
LOG_FILE = os.path.join(DATA_DIR, "activity.jsonl")
SETTINGS_FILE = os.path.join(DATA_DIR, "settings.json")

_backups = None
_logs = []
_session = {"restore_point": {"status": "idle", "message": "", "ts": 0}}


def _load_backups():
    global _backups
    if _backups is None:
        try:
            with open(BACKUP_FILE, "r", encoding="utf-8") as f:
                _backups = json.load(f)
        except Exception:
            _backups = {}
    return _backups


def _save_backups():
    try:
        tmp = BACKUP_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(_backups or {}, f, indent=1, ensure_ascii=False)
        os.replace(tmp, BACKUP_FILE)
    except Exception:
        pass


def key(app, tid):
    return f"{app}:{tid}"


def get_backup(app, tid):
    with _LOCK:
        return _load_backups().get(key(app, tid))


def set_backup(app, tid, record):
    with _LOCK:
        _load_backups()[key(app, tid)] = record
        _save_backups()


def del_backup(app, tid):
    with _LOCK:
        if key(app, tid) in _load_backups():
            del _load_backups()[key(app, tid)]
            _save_backups()


def all_backups(app=None):
    with _LOCK:
        b = _load_backups()
        if app is None:
            return dict(b)
        prefix = app + ":"
        return {k: v for k, v in b.items() if k.startswith(prefix)}


def log(level, app, message):
    """Append an activity entry (level: info | ok | warn | error)."""
    entry = {"ts": time.time(), "level": level, "app": app, "message": message}
    with _LOCK:
        _logs.append(entry)
        if len(_logs) > 800:
            del _logs[: len(_logs) - 800]
        try:
            with open(LOG_FILE, "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except Exception:
            pass
    return entry


def get_logs(limit=250):
    with _LOCK:
        return list(_logs)[-limit:]


def load_logs_from_disk():
    if _logs:
        return
    try:
        with open(LOG_FILE, "r", encoding="utf-8") as f:
            for line in f.readlines()[-800:]:
                line = line.strip()
                if not line:
                    continue
                try:
                    _logs.append(json.loads(line))
                except Exception:
                    pass
    except FileNotFoundError:
        pass


def get_settings():
    try:
        with open(SETTINGS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def save_settings(s):
    try:
        with open(SETTINGS_FILE, "w", encoding="utf-8") as f:
            json.dump(s, f, indent=1)
    except Exception:
        pass


def session():
    return _session
