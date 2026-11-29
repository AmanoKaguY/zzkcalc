from __future__ import annotations

import json
import mimetypes
import sys
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import unquote, urlparse

from .config import AppConfig
from .storage import StateStorage
from .updater import UpdateManager

EXPLICIT_MIME: dict[str, str] = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


class _QuietThreadingHTTPServer(ThreadingHTTPServer):
    def handle_error(self, request: Any, client_address: Any) -> None:
        _, exc, _ = sys.exc_info()
        if isinstance(exc, (ConnectionAbortedError, ConnectionResetError, BrokenPipeError)):
            return
        super().handle_error(request, client_address)


class LocalAppServer:
    """Lightweight localhost HTTP server serving web/, /api/storage, and /api/client/*."""

    def __init__(
        self,
        config: AppConfig,
        storage: StateStorage,
        updater: UpdateManager | None = None,
    ) -> None:
        self._config = config
        self._storage = storage
        self._updater = updater or UpdateManager(config)
        self._httpd: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None

    @property
    def url(self) -> str:
        if self._httpd is None:
            raise RuntimeError("Server not started")
        host, port = self._httpd.server_address
        return f"http://{host}:{port}/"

    def start(self) -> str:
        config = self._config
        storage = self._storage
        updater = self._updater
        version = config.version

        def resolve_active_web_root():
            ext = config.app_root / "web"
            if (ext / "index.html").is_file():
                return ext.resolve()
            return config.web_dir.resolve()

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
                return

            def _send_json(self, status: HTTPStatus, payload: dict[str, Any]) -> None:
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                try:
                    self.send_response(status)
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(body)
                except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
                    pass

            def _read_json_body(self) -> dict[str, Any]:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0:
                    return {}
                if length > 2 * 1024 * 1024:
                    raise ValueError("Invalid payload size")
                raw = self.rfile.read(length)
                data = json.loads(raw.decode("utf-8"))
                return data if isinstance(data, dict) else {}

            def _serve_file(self, rel_path: str) -> None:
                web_root = resolve_active_web_root()
                clean = rel_path.lstrip("/") or "index.html"
                candidate = (web_root / clean).resolve()
                try:
                    candidate.relative_to(web_root)
                except ValueError:
                    self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
                    return

                if candidate.is_dir():
                    candidate = candidate / "index.html"

                if not candidate.is_file():
                    self.send_error(HTTPStatus.NOT_FOUND, "Not Found")
                    return

                ext = candidate.suffix.lower()
                mime = EXPLICIT_MIME.get(ext)
                if not mime:
                    guessed, _ = mimetypes.guess_type(str(candidate))
                    mime = guessed or "application/octet-stream"

                data = candidate.read_bytes()
                try:
                    self.send_response(HTTPStatus.OK)
                    self.send_header("Content-Type", mime)
                    self.send_header("Content-Length", str(len(data)))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    self.wfile.write(data)
                except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
                    pass

            def do_GET(self) -> None:  # noqa: N802
                path = unquote(urlparse(self.path).path)
                if path == "/api/health":
                    self._send_json(HTTPStatus.OK, {"ok": True, "version": version})
                    return
                if path == "/api/storage":
                    self._send_json(HTTPStatus.OK, {"state": storage.load()})
                    return
                if path == "/api/client/status":
                    self._send_json(HTTPStatus.OK, updater.status())
                    return
                self._serve_file(path)

            def _handle_storage_write(self) -> None:
                try:
                    payload = self._read_json_body()
                    state = payload.get("state")
                    if not isinstance(state, dict):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "Missing state object"})
                        return
                    storage.save(state)
                    self._send_json(HTTPStatus.OK, {"ok": True})
                except Exception as exc:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})

            def do_PUT(self) -> None:  # noqa: N802
                path = unquote(urlparse(self.path).path)
                if path == "/api/storage":
                    self._handle_storage_write()
                    return
                self.send_error(HTTPStatus.NOT_FOUND, "Not Found")

            def do_POST(self) -> None:  # noqa: N802
                path = unquote(urlparse(self.path).path)
                if path == "/api/storage":
                    self._handle_storage_write()
                    return
                if path == "/api/client/config":
                    try:
                        payload = self._read_json_body()
                        result = updater.update_config(
                            manifest_url=payload.get("updateManifestUrl") if "updateManifestUrl" in payload else None,
                            mirror_urls=payload.get("updateMirrorUrls") if isinstance(payload.get("updateMirrorUrls"), list) else None,
                            auto_check=payload.get("autoCheckUpdate") if "autoCheckUpdate" in payload else None,
                        )
                        self._send_json(HTTPStatus.OK, result)
                    except Exception as exc:
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                    return
                if path == "/api/client/update/check":
                    self._send_json(HTTPStatus.OK, updater.check_update())
                    return
                if path == "/api/client/update/apply":
                    self._send_json(HTTPStatus.OK, updater.apply_update_async())
                    return
                if path == "/api/client/restart":
                    restarted = updater.trigger_restart_and_apply_exe()
                    self._send_json(HTTPStatus.OK, {"ok": restarted})
                    return
                self.send_error(HTTPStatus.NOT_FOUND, "Not Found")

        self._httpd = _QuietThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self._httpd.daemon_threads = True
        self._thread = threading.Thread(target=self._httpd.serve_forever, name="zzk-http", daemon=True)
        self._thread.start()
        return self.url

    def stop(self) -> None:
        if self._httpd is not None:
            self._httpd.shutdown()
            self._httpd.server_close()
            self._httpd = None
        if self._thread is not None:
            self._thread.join(timeout=2.0)
            self._thread = None
