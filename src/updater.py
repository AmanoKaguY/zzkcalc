from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from .config import AppConfig, save_client_config_patch

USER_AGENT = "ZZKValueCalc-Updater/3.3"
HTTP_TIMEOUT = 15


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def parse_version(ver: str) -> tuple[int, ...]:
    nums = [int(m) for m in re.findall(r"\d+", str(ver or ""))]
    return tuple(nums) if nums else (0,)


def is_version_newer(remote: str, local: str) -> bool:
    r = parse_version(remote)
    l = parse_version(local)
    length = max(len(r), len(l))
    r_pad = r + (0,) * (length - len(r))
    l_pad = l + (0,) * (length - len(l))
    return r_pad > l_pad


def _http_get_bytes(url: str, timeout: int = HTTP_TIMEOUT) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _safe_rel_path(rel: str) -> Path:
    norm = rel.replace("\\", "/").lstrip("/")
    p = Path(norm)
    if not norm or p.is_absolute() or ".." in p.parts:
        raise ValueError(f"Unsafe relative path in manifest: {rel!r}")
    return p


class UpdateManager:
    """Incremental updater supporting Gitee / GitHub raw manifests + mirror fallback."""

    def __init__(self, config: AppConfig) -> None:
        self._config = config
        self._lock = threading.Lock()
        self._manifest_url = config.update_manifest_url
        self._mirror_urls = list(config.update_mirror_urls)
        self._auto_check = config.auto_check_update
        self._app_version = config.version
        self._web_version = config.web_version
        self._staged_exe: Path | None = None
        self._staged_app_version: str = ""
        self._state: dict[str, Any] = {
            "phase": "idle",  # idle | checking | available | downloading | applying | done | error
            "message": "",
            "error": "",
            "completedFiles": 0,
            "totalFiles": 0,
            "hotReloaded": False,
            "restartRequired": False,
            "lastCheck": None,
            "activeSource": "",
        }
        self._pending_manifest: dict[str, Any] | None = None
        self._pending_manifest_url: str = ""
        self._pending_web_files: list[dict[str, Any]] = []
        self._pending_exe: dict[str, Any] | None = None

    def status(self) -> dict[str, Any]:
        with self._lock:
            return {
                "appVersion": self._app_version,
                "webVersion": self._web_version,
                "portable": self._config.portable,
                "desktopMode": True,
                "frozen": bool(getattr(sys, "frozen", False)),
                "updateManifestUrl": self._manifest_url,
                "updateMirrorUrls": list(self._mirror_urls),
                "autoCheckUpdate": self._auto_check,
                "update": json.loads(json.dumps(self._state)),
            }

    def update_config(
        self,
        *,
        manifest_url: str | None = None,
        mirror_urls: list[str] | None = None,
        auto_check: bool | None = None,
    ) -> dict[str, Any]:
        patch: dict[str, Any] = {}
        with self._lock:
            if manifest_url is not None:
                self._manifest_url = manifest_url.strip()
                patch["updateManifestUrl"] = self._manifest_url
            if mirror_urls is not None:
                self._mirror_urls = [str(u).strip() for u in mirror_urls if str(u).strip()]
                patch["updateMirrorUrls"] = self._mirror_urls
            if auto_check is not None:
                self._auto_check = bool(auto_check)
                patch["autoCheckUpdate"] = self._auto_check
        if patch:
            save_client_config_patch(self._config.config_file, patch)
        return self.status()

    def _candidate_urls(self) -> list[str]:
        urls: list[str] = []
        if self._manifest_url:
            urls.append(self._manifest_url)
        for u in self._mirror_urls:
            if u and u not in urls:
                urls.append(u)
        return urls

    def start_background_auto_check(self, delay_sec: float = 1.5) -> None:
        with self._lock:
            if not self._auto_check or not self._candidate_urls():
                return

        def _worker() -> None:
            threading.Event().wait(delay_sec)
            try:
                self.check_update(silent_if_unconfigured=True)
            except Exception:
                pass

        threading.Thread(target=_worker, name="zzk-auto-update", daemon=True).start()

    def _fetch_manifest(self) -> tuple[dict[str, Any], str]:
        urls = self._candidate_urls()
        if not urls:
            raise ValueError("尚未配置更新源地址（latest.json）")
        errors: list[str] = []
        for url in urls:
            try:
                raw = _http_get_bytes(url)
                data = json.loads(raw.decode("utf-8"))
                if not isinstance(data, dict):
                    raise ValueError("更新清单格式无效（非 JSON 对象）")
                return data, url
            except Exception as exc:
                errors.append(f"{url}: {exc}")
        raise RuntimeError("所有更新源均请求失败：\n" + "\n".join(errors))

    def check_update(self, *, silent_if_unconfigured: bool = False) -> dict[str, Any]:
        with self._lock:
            if self._state["phase"] in ("downloading", "applying"):
                return self.status()
            if not self._candidate_urls():
                if not silent_if_unconfigured:
                    self._state.update({
                        "phase": "error",
                        "error": "请先填写更新源地址（例如 Gitee / GitHub 的 latest.json 链接）",
                        "message": "",
                    })
                return self.status()
            self._state.update({
                "phase": "checking",
                "message": "正在检查更新清单…",
                "error": "",
            })

        try:
            manifest, source_url = self._fetch_manifest()
            base_url = urljoin(source_url, str(manifest.get("baseUrl", "./")))

            web_root = self._config.app_root / "web"
            changed_web: list[dict[str, Any]] = []
            raw_web_files = manifest.get("webFiles")
            if isinstance(raw_web_files, dict):
                for rel_key, meta in raw_web_files.items():
                    if not isinstance(meta, dict):
                        continue
                    rel_path = _safe_rel_path(rel_key)
                    expected_sha = str(meta.get("sha256", "")).strip().lower()
                    file_size = int(meta.get("size", 0) or 0)
                    remote_rel = str(meta.get("url") or meta.get("path") or f"web/{rel_path.as_posix()}")
                    file_url = urljoin(base_url, remote_rel)

                    local_file = web_root / rel_path
                    needs = not local_file.is_file()
                    if not needs and expected_sha:
                        needs = sha256_file(local_file) != expected_sha
                    if needs:
                        changed_web.append({
                            "rel": rel_path.as_posix(),
                            "sha256": expected_sha,
                            "size": file_size,
                            "url": file_url,
                        })

            remote_app_ver = str(manifest.get("appVersion", self._app_version)).strip()
            remote_web_ver = str(manifest.get("webVersion", remote_app_ver)).strip()
            exe_meta = manifest.get("exe") if isinstance(manifest.get("exe"), dict) else None
            need_exe = False
            pending_exe: dict[str, Any] | None = None
            if exe_meta and exe_meta.get("url"):
                exe_ver = str(exe_meta.get("version") or remote_app_ver).strip()
                if is_version_newer(exe_ver, self._app_version):
                    need_exe = True
                    pending_exe = {
                        "version": exe_ver,
                        "sha256": str(exe_meta.get("sha256", "")).strip().lower(),
                        "size": int(exe_meta.get("size", 0) or 0),
                        "url": urljoin(base_url, str(exe_meta["url"])),
                    }

            available = bool(changed_web or need_exe)
            est_bytes = sum(int(f["size"]) for f in changed_web) + (int(pending_exe["size"]) if pending_exe else 0)
            notes = str(manifest.get("notes", "")).strip()

            check_info = {
                "available": available,
                "remoteAppVersion": remote_app_ver,
                "remoteWebVersion": remote_web_ver,
                "needWeb": bool(changed_web),
                "changedWebCount": len(changed_web),
                "changedWebFiles": [f["rel"] for f in changed_web],
                "needExe": need_exe,
                "downloadBytesEst": est_bytes,
                "notes": notes,
                "publishedAt": str(manifest.get("publishedAt", "")),
                "sourceUrl": source_url,
            }

            with self._lock:
                self._pending_manifest = manifest
                self._pending_manifest_url = source_url
                self._pending_web_files = changed_web
                self._pending_exe = pending_exe
                self._state.update({
                    "phase": "available" if available else "idle",
                    "message": "发现可用更新" if available else "当前已是最新版本",
                    "error": "",
                    "activeSource": source_url,
                    "lastCheck": check_info,
                })
        except Exception as exc:
            with self._lock:
                self._state.update({
                    "phase": "error",
                    "error": str(exc),
                    "message": "",
                })
        return self.status()

    def apply_update_async(self) -> dict[str, Any]:
        with self._lock:
            if self._state["phase"] in ("downloading", "applying"):
                return self.status()
            if not self._pending_web_files and not self._pending_exe:
                self._state.update({"phase": "idle", "message": "暂无可应用的更新", "error": ""})
                return self.status()

            web_jobs = list(self._pending_web_files)
            exe_job = dict(self._pending_exe) if self._pending_exe else None
            manifest = dict(self._pending_manifest or {})
            total = len(web_jobs) + (1 if exe_job else 0)
            self._state.update({
                "phase": "downloading",
                "message": f"正在下载增量更新（0/{total}）…",
                "error": "",
                "completedFiles": 0,
                "totalFiles": total,
            })

        threading.Thread(
            target=self._run_apply,
            args=(web_jobs, exe_job, manifest),
            name="zzk-apply-update",
            daemon=True,
        ).start()
        return self.status()

    def _run_apply(
        self,
        web_jobs: list[dict[str, Any]],
        exe_job: dict[str, Any] | None,
        manifest: dict[str, Any],
    ) -> None:
        staging = self._config.staging_dir
        try:
            if staging.exists():
                shutil.rmtree(staging, ignore_errors=True)
            staging.mkdir(parents=True, exist_ok=True)

            total = len(web_jobs) + (1 if exe_job else 0)
            done = 0
            staged_web: list[tuple[Path, Path]] = []

            for item in web_jobs:
                rel = _safe_rel_path(item["rel"])
                data = _http_get_bytes(item["url"])
                expected_sha = item.get("sha256", "")
                if expected_sha:
                    actual = hashlib.sha256(data).hexdigest().lower()
                    if actual != expected_sha:
                        raise RuntimeError(f"文件校验失败：{item['rel']}")
                tmp_dst = staging / "web" / rel
                tmp_dst.parent.mkdir(parents=True, exist_ok=True)
                tmp_dst.write_bytes(data)
                staged_web.append((tmp_dst, self._config.app_root / "web" / rel))
                done += 1
                with self._lock:
                    self._state.update({
                        "completedFiles": done,
                        "message": f"正在下载增量更新（{done}/{total}）…",
                    })

            staged_exe_path: Path | None = None
            if exe_job:
                data = _http_get_bytes(exe_job["url"], timeout=60)
                expected_sha = exe_job.get("sha256", "")
                if expected_sha:
                    actual = hashlib.sha256(data).hexdigest().lower()
                    if actual != expected_sha:
                        raise RuntimeError("主程序安装包 SHA-256 校验失败")
                staged_exe_path = staging / "zzk-value-calc.new.exe"
                staged_exe_path.write_bytes(data)
                done += 1
                with self._lock:
                    self._state.update({
                        "completedFiles": done,
                        "message": f"正在下载增量更新（{done}/{total}）…",
                    })

            with self._lock:
                self._state.update({"phase": "applying", "message": "正在写入更新文件…"})

            # Ensure portable web/ directory exists (seed from bundled web if needed)
            target_web_root = self._config.app_root / "web"
            if not target_web_root.is_dir() and self._config.web_dir.is_dir():
                shutil.copytree(self._config.web_dir, target_web_root)

            for src_file, dst_file in staged_web:
                dst_file.parent.mkdir(parents=True, exist_ok=True)
                tmp_target = dst_file.with_suffix(dst_file.suffix + ".upd")
                shutil.copy2(src_file, tmp_target)
                os.replace(tmp_target, dst_file)

            remote_web_ver = str(manifest.get("webVersion") or manifest.get("appVersion") or self._web_version)
            if staged_web:
                save_client_config_patch(self._config.config_file, {"webVersion": remote_web_ver})

            with self._lock:
                if staged_web:
                    self._web_version = remote_web_ver
                if staged_exe_path and exe_job:
                    self._staged_exe = staged_exe_path
                    self._staged_app_version = str(exe_job.get("version") or self._app_version)
                self._pending_web_files = []
                self._pending_exe = None
                hot_reloaded = bool(staged_web)
                restart_required = bool(staged_exe_path)
                if restart_required:
                    msg = f"新版本 v{self._staged_app_version} 已就绪，点击「立即重启客户端」完成替换"
                else:
                    msg = f"增量更新完成（{len(staged_web)} 个文件），点击「刷新界面」立即生效"
                last_check = self._state.get("lastCheck")
                if isinstance(last_check, dict):
                    last_check["available"] = False
                self._state.update({
                    "phase": "done",
                    "message": msg,
                    "error": "",
                    "hotReloaded": hot_reloaded,
                    "restartRequired": restart_required,
                })
        except Exception as exc:
            with self._lock:
                self._state.update({
                    "phase": "error",
                    "error": f"更新失败：{exc}",
                    "message": "",
                })

    def trigger_restart_and_apply_exe(self) -> bool:
        """Schedule exe swap (if staged) and restart current process."""
        if not getattr(sys, "frozen", False):
            return False

        current_exe = Path(sys.executable).resolve()
        with self._lock:
            staged_exe = self._staged_exe
            new_ver = self._staged_app_version

        if staged_exe and staged_exe.is_file():
            if new_ver:
                save_client_config_patch(self._config.config_file, {"appVersion": new_ver})
            bat_path = self._config.staging_dir / "apply_exe.bat"
            bat_path.parent.mkdir(parents=True, exist_ok=True)
            pid = os.getpid()
            script = (
                "@echo off\r\n"
                "chcp 65001 >nul\r\n"
                ":waitloop\r\n"
                f'tasklist /FI "PID eq {pid}" | find "{pid}" >nul\r\n'
                "if not errorlevel 1 (\r\n"
                "  timeout /t 1 /nobreak >nul\r\n"
                "  goto waitloop\r\n"
                ")\r\n"
                f'move /Y "{staged_exe}" "{current_exe}" >nul\r\n'
                f'start "" "{current_exe}"\r\n'
                'del "%~f0"\r\n'
            )
            bat_path.write_text(script, encoding="utf-8")
            subprocess.Popen(
                ["cmd.exe", "/c", str(bat_path)],
                creationflags=subprocess.CREATE_NO_WINDOW,
                close_fds=True,
            )
        else:
            subprocess.Popen([str(current_exe)], close_fds=True)

        threading.Timer(0.25, lambda: os._exit(0)).start()
        return True
