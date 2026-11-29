from __future__ import annotations

import json
import os
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class AppConfig:
    app_root: Path
    config_file: Path
    web_dir: Path
    userdata_dir: Path
    state_file: Path
    webview_cache_dir: Path
    staging_dir: Path
    title: str
    width: int
    height: int
    min_width: int
    min_height: int
    version: str
    web_version: str
    portable: bool
    debug: bool
    update_manifest_url: str
    update_mirror_urls: tuple[str, ...]
    auto_check_update: bool


def _detect_app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def _resolve_web_dir(app_root: Path) -> Path:
    external_web = app_root / "web"
    if (external_web / "index.html").is_file():
        return external_web
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        bundled_web = Path(meipass) / "web"
        if (bundled_web / "index.html").is_file():
            return bundled_web
    return external_web


def _load_raw_client_config(cfg_path: Path) -> dict[str, Any]:
    if not cfg_path.is_file():
        return {}
    try:
        data = json.loads(cfg_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_client_config_patch(cfg_path: Path, patch: dict[str, Any]) -> dict[str, Any]:
    """Atomically merge patch keys into client-config.json."""
    current = _load_raw_client_config(cfg_path)
    current.update(patch)
    cfg_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = cfg_path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp_path, cfg_path)
    return current


def load_app_config() -> AppConfig:
    app_root = _detect_app_root()
    cfg_path = app_root / "client-config.json"
    raw = _load_raw_client_config(cfg_path)
    web_dir = _resolve_web_dir(app_root)
    userdata_dir = app_root / str(raw.get("userdataDir", "userdata"))
    userdata_dir.mkdir(parents=True, exist_ok=True)
    webview_cache_dir = userdata_dir / "webview"
    webview_cache_dir.mkdir(parents=True, exist_ok=True)
    staging_dir = userdata_dir / "update_staging"

    window_cfg = raw.get("window") if isinstance(raw.get("window"), dict) else {}
    mirrors_raw = raw.get("updateMirrorUrls")
    mirrors = tuple(
        str(u).strip()
        for u in (mirrors_raw if isinstance(mirrors_raw, list) else [])
        if str(u).strip()
    )

    return AppConfig(
        app_root=app_root,
        config_file=cfg_path,
        web_dir=web_dir,
        userdata_dir=userdata_dir,
        state_file=userdata_dir / "state.json",
        webview_cache_dir=webview_cache_dir,
        staging_dir=staging_dir,
        title=str(raw.get("title", "终之空 · 属性价值计算器")),
        width=int(window_cfg.get("width", 1420)),
        height=int(window_cfg.get("height", 900)),
        min_width=int(window_cfg.get("minWidth", 980)),
        min_height=int(window_cfg.get("minHeight", 680)),
        version=str(raw.get("appVersion", "3.3.0")),
        web_version=str(raw.get("webVersion", raw.get("appVersion", "3.3.0"))),
        portable=bool(raw.get("portable", True)),
        debug=bool(raw.get("debug", False)),
        update_manifest_url=str(raw.get("updateManifestUrl", "")).strip(),
        update_mirror_urls=mirrors,
        auto_check_update=bool(raw.get("autoCheckUpdate", True)),
    )
