"""Local HTTP server + JSON API for the Gintoki Tweaks desktop UI."""
import ctypes
import http.server
import json
import os
import secrets
import socketserver
import sys
import threading
import time
import urllib.parse

from . import paths
from .backend import catalog, cleaner, engine, insights, store
from .backend.winutil import is_admin

ROOT = paths.APP_ROOT
WEB_DIR = paths.WEB_DIR

TWEAK_LOCK = threading.Lock()
MIME = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2",
}


class State:
    auto_rp_done = False
    auto_exit = False
    started = time.time()


def build_state():
    backups = store.all_backups()
    apps = {}
    for aid, spec in catalog.APPS.items():
        tws = []
        for t in spec["tweaks"]:
            b = backups.get(f"{aid}:{t['id']}")
            applied = bool(b and b.get("applied"))
            tws.append({
                "id": t["id"], "name": t["name"], "desc": t["desc"], "cat": t["cat"], "risk": t["risk"],
                "rec": bool(t.get("rec")), "reboot": bool(t.get("reboot")), "admin": bool(t.get("admin")),
                "oneshot": bool(t.get("oneshot")), "always_on": bool(t.get("always_on")),
                "applied": applied, "applied_ts": (b or {}).get("ts"),
                "writes": catalog.describe_actions(t),
            })
        apps[aid] = {"id": aid, "name": spec["name"], "tagline": spec["tagline"], "short": spec["short"],
                     "desc": spec["desc"], "cats": spec["cats"], "tweaks": tws}
    system = cleaner.system_info()
    system["data_dir"] = store.DATA_DIR
    return {
        "ok": True, "system": system, "restore_point": cleaner.restore_point_status(),
        "apps": apps, "logs": store.get_logs(80),
        "backups_count": sum(1 for b in backups.values() if b.get("applied")),
    }


def _maybe_auto_restore_point():
    if State.auto_rp_done or not is_admin():
        return
    State.auto_rp_done = True
    cur = cleaner.restore_point_status()
    if cur.get("status") != "working":
        cleaner.request_restore_point("Gintoki Tweaks — before first change")


def _apply_many(app, ids):
    tmap = catalog.tweak_map(app)
    results = []
    for tid in ids:
        tw = tmap.get(tid)
        if not tw:
            results.append({"id": tid, "ok": False, "message": "Unknown tweak"})
            continue
        try:
            r = engine.apply_tweak(app, tw)
        except Exception as e:  # noqa: BLE001
            r = {"ok": False, "message": str(e)}
        results.append({"id": tid, "ok": r.get("ok", False), "message": r.get("message", "")})
    return results


def _revert_many(app, ids):
    tmap = catalog.tweak_map(app)
    results = []
    for tid in ids:
        tw = tmap.get(tid)
        if not tw:
            results.append({"id": tid, "ok": False, "message": "Unknown tweak"})
            continue
        try:
            r = engine.revert_tweak(app, tw)
        except Exception as e:  # noqa: BLE001
            r = {"ok": False, "message": str(e)}
        results.append({"id": tid, "ok": r.get("ok", False), "message": r.get("message", "")})
    return results


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "GintokiTweaks/1.1"
    protocol_version = "HTTP/1.1"

    # ── plumbing ──
    def log_message(self, fmt, *args):  # quiet
        pass

    def _send_json(self, obj, status=200):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def _send_file(self, relpath):
        web_root = os.path.normpath(WEB_DIR)
        full = os.path.normpath(os.path.join(web_root, relpath.lstrip("/\\")))
        if not full.startswith(web_root + os.sep) or not os.path.isfile(full):
            self._send_json({"ok": False, "error": "Not found"}, 404)
            return
        ext = os.path.splitext(full)[1].lower()
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        self.send_header("Content-Type", MIME.get(ext, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _read_json(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if n <= 0:
            return {}
        if n > 2 * 1024 * 1024:
            raise ValueError("Request too large")
        raw = self.rfile.read(n)
        try:
            return json.loads(raw.decode("utf-8"))
        except Exception:
            return {}

    def _check(self, api=True):
        host = (self.headers.get("Host") or "").lower()
        if not (host.startswith("127.0.0.1") or host.startswith("localhost") or host.startswith("[::1]")):
            return False
        if api and self.headers.get("X-Gintoki-Token") != self.server.token:
            return False
        return True

    def _touch(self):
        now = time.time()
        self.server.last_seen = now
        if not self.server.first_seen:
            self.server.first_seen = now

    # ── GET ──
    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)
        try:
            if path.startswith("/api/"):
                if not self._check(api=True):
                    return self._send_json({"ok": False, "error": "Unauthorised"}, 403)
                self._touch()
                return self._route_get(path, qs)
            if not self._check(api=False):
                return self._send_json({"ok": False, "error": "Forbidden host"}, 403)
            if path in ("/", "/index.html"):
                return self._send_file("index.html")
            if path == "/favicon.ico":
                return self._send_file("favicon.svg")
            return self._send_file(path)
        except Exception as e:  # noqa: BLE001
            try:
                self._send_json({"ok": False, "error": str(e)}, 500)
            except Exception:
                pass

    def _route_get(self, path, qs):
        if path == "/api/state":
            return self._send_json(build_state())
        if path == "/api/ping":
            host = (qs.get("host") or ["1.1.1.1"])[0]
            return self._send_json(cleaner.ping_host(host))
        if path == "/api/netinfo":
            return self._send_json({"ok": True, **cleaner.net_info()})
        if path == "/api/logs":
            return self._send_json({"ok": True, "logs": store.get_logs(300)})
        if path == "/api/restore_point":
            return self._send_json({"ok": True, **cleaner.restore_point_status()})
        if path == "/api/clean/scan":
            return self._send_json({"ok": True, "targets": cleaner.scan_cleaner(), "drives": cleaner.list_drives()})
        if path == "/api/drives":
            return self._send_json({"ok": True, "drives": cleaner.list_drives()})
        if path == "/api/games/scan":
            return self._send_json({"ok": True, "games": cleaner.scan_games()})
        if path == "/api/startup":
            return self._send_json({"ok": True, "items": cleaner.list_startup()})
        if path == "/api/storage":
            p = (qs.get("path") or [None])[0]
            res = cleaner.storage_scan(p)
            return self._send_json({"ok": "error" not in res, **res})
        if path == "/api/services":
            return self._send_json({"ok": True, **cleaner.list_services()})
        if path == "/api/tasks":
            return self._send_json({"ok": True, **cleaner.list_tasks()})
        if path == "/api/monitor":
            return self._send_json(insights.monitor_snapshot())
        if path == "/api/latency/scan":
            return self._send_json(insights.latency_scan())
        if path == "/api/diagnostics":
            return self._send_json(insights.diagnostics())
        if path == "/api/presets":
            return self._send_json(insights.presets_payload())
        return self._send_json({"ok": False, "error": "Unknown endpoint"}, 404)

    # ── POST ──
    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        try:
            if not self._check(api=True):
                return self._send_json({"ok": False, "error": "Unauthorised"}, 403)
            self._touch()
            body = self._read_json()
            if path == "/api/elevate":
                return self._route_elevate()
            if path == "/api/quit":
                self._send_json({"ok": True})
                threading.Thread(target=lambda: (time.sleep(0.35), os._exit(0)), daemon=True).start()
                return
            return self._route_post(path, body)
        except Exception as e:  # noqa: BLE001
            try:
                self._send_json({"ok": False, "error": str(e)}, 500)
            except Exception:
                pass

    def _route_elevate(self):
        if is_admin():
            return self._send_json({"ok": False, "message": "Already running as administrator"})
        try:
            if paths.FROZEN:
                exe = sys.executable
                rc = ctypes.windll.shell32.ShellExecuteW(None, "runas", exe, "--elevated", os.path.dirname(exe), 1)
            else:
                exe = sys.executable
                cand = os.path.join(os.path.dirname(exe), "pythonw.exe")
                if os.path.exists(cand):
                    exe = cand
                script = os.path.join(ROOT, "gintoki.py")
                rc = ctypes.windll.shell32.ShellExecuteW(None, "runas", exe, '"%s" --elevated' % script, ROOT, 1)
        except Exception as e:  # noqa: BLE001
            return self._send_json({"ok": False, "message": f"Could not request elevation: {e}"})
        if int(rc) <= 32:
            return self._send_json({"ok": False, "message": "Elevation was cancelled or could not be started"})
        store.log("info", "system", "Relaunching as administrator")
        threading.Thread(target=lambda: (time.sleep(1.2), os._exit(0)), daemon=True).start()
        return self._send_json({"ok": True})

    def _route_post(self, path, body):
        if path == "/api/apply":
            app = body.get("app")
            ids = body.get("ids") or []
            if app not in catalog.APPS:
                return self._send_json({"ok": False, "error": "Unknown app"}, 400)
            _maybe_auto_restore_point()
            with TWEAK_LOCK:
                results = _apply_many(app, ids)
            return self._send_json({"ok": all(r["ok"] for r in results) if results else True, "results": results})

        if path == "/api/revert":
            app = body.get("app")
            ids = body.get("ids") or []
            if app not in catalog.APPS:
                return self._send_json({"ok": False, "error": "Unknown app"}, 400)
            with TWEAK_LOCK:
                results = _revert_many(app, ids)
            return self._send_json({"ok": all(r["ok"] for r in results) if results else True, "results": results})

        if path == "/api/apply_recommended":
            app = body.get("app")
            if app not in catalog.APPS:
                return self._send_json({"ok": False, "error": "Unknown app"}, 400)
            spec = catalog.APPS[app]
            backups = store.all_backups(app)
            ids = [t["id"] for t in spec["tweaks"]
                   if t.get("rec") and not t.get("oneshot") and not t.get("always_on")
                   and not (backups.get(f"{app}:{t['id']}") or {}).get("applied")]
            _maybe_auto_restore_point()
            with TWEAK_LOCK:
                results = _apply_many(app, ids)
            ok_n = sum(1 for r in results if r["ok"])
            store.log("ok", app, f"Apply Recommended: {ok_n}/{len(results)} tweaks applied")
            return self._send_json({"ok": True, "results": results, "applied": ok_n, "total": len(results)})

        if path == "/api/restore_defaults":
            app = body.get("app")
            if app not in catalog.APPS:
                return self._send_json({"ok": False, "error": "Unknown app"}, 400)
            with TWEAK_LOCK:
                res = engine.restore_app(app, catalog.APPS[app]["tweaks"])
            store.log("info", app, f"Restore Defaults: {res['reverted']} tweaks reverted")
            return self._send_json({"ok": True, **res})

        if path == "/api/restore_point":
            st = cleaner.request_restore_point("Gintoki Tweaks — manual")
            return self._send_json({"ok": True, **st})

        if path == "/api/clean/scan":
            ids = body.get("ids")
            return self._send_json({"ok": True, "targets": cleaner.scan_cleaner(ids)})

        if path == "/api/clean/run":
            ids = body.get("ids") or []
            if not isinstance(ids, list):
                return self._send_json({"ok": False, "error": "ids must be a list"}, 400)
            return self._send_json({"ok": True, **cleaner.clean_selected(ids)})

        if path == "/api/games/run":
            ids = body.get("ids") or []
            return self._send_json({"ok": True, **cleaner.clean_games(ids)})

        if path == "/api/drives/optimize":
            letters = body.get("letters")
            if letters is not None and not isinstance(letters, list):
                return self._send_json({"ok": False, "message": "letters must be a list"}, 400)
            return self._send_json(cleaner.optimize_drives(letters))

        if path == "/api/startup/toggle":
            return self._send_json(cleaner.toggle_startup(body.get("id"), bool(body.get("enable"))))

        if path == "/api/startup/delete":
            return self._send_json(cleaner.delete_startup(body.get("id")))

        if path == "/api/services/action":
            return self._send_json(cleaner.service_action(body.get("name"), body.get("action"), body.get("mode")))

        if path == "/api/tasks/action":
            return self._send_json(cleaner.task_action(body.get("path"), body.get("name"), body.get("action")))

        if path == "/api/latency/fix":
            with TWEAK_LOCK:
                r = insights.latency_fix(body.get("id"))
            return self._send_json(r)

        if path == "/api/preset/apply":
            with TWEAK_LOCK:
                r = insights.apply_preset(body.get("id"))
            return self._send_json(r, 200 if r.get("ok") else 400)

        return self._send_json({"ok": False, "error": "Unknown endpoint"}, 404)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def handle_error(self, request, client_address):
        # Browsers routinely reset keep-alive sockets when a window or tab closes;
        # that is not an application error worth printing a traceback for.
        import sys
        if sys.exc_info()[0] in (ConnectionResetError, ConnectionAbortedError, BrokenPipeError, TimeoutError):
            return
        super().handle_error(request, client_address)


def make_server(port=47821):
    token = secrets.token_hex(16)
    srv = Server(("127.0.0.1", int(port)), Handler)
    srv.token = token
    srv.last_seen = 0
    srv.first_seen = 0
    return srv


def pick_port(preferred=47821):
    import socket
    for p in range(preferred, preferred + 25):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            try:
                s.bind(("127.0.0.1", p))
            finally:
                s.close()
            return p
        except OSError:
            continue
    return 0
