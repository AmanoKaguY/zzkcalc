"""Generate incremental update manifest (update/latest.json + update/web/) for Git hosting (Gitee / GitHub)."""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORKSPACE_ROOT = ROOT.parent.parent
WEB_SRC = ROOT / "web"
EXE_PATH = WORKSPACE_ROOT / "ZZKValueCalc" / "zzk-value-calc.exe"
DEFAULT_OUT = ROOT


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest().lower()


def load_app_version() -> str:
    cfg = ROOT / "client-config.json"
    if cfg.is_file():
        data = json.loads(cfg.read_text(encoding="utf-8"))
        return str(data.get("appVersion", "3.3.0"))
    return "3.3.0"


def publish(
    out_dir: Path,
    app_version: str,
    web_version: str,
    notes: str,
    exe_url: str,
) -> Path:
    update_dir = out_dir / "update"
    web_dst = update_dir / "web"
    if web_dst.exists():
        shutil.rmtree(web_dst)
    shutil.copytree(WEB_SRC, web_dst)

    web_files: dict[str, dict[str, object]] = {}
    for file_path in sorted(web_dst.rglob("*")):
        if not file_path.is_file():
            continue
        rel = file_path.relative_to(web_dst).as_posix()
        web_files[rel] = {
            "sha256": sha256_file(file_path),
            "size": file_path.stat().st_size,
            "path": f"web/{rel}",
        }

    tz_cn = timezone(timedelta(hours=8))
    manifest: dict[str, object] = {
        "schemaVersion": 1,
        "appVersion": app_version,
        "webVersion": web_version,
        "publishedAt": datetime.now(tz_cn).isoformat(timespec="seconds"),
        "notes": notes,
        "baseUrl": "./",
        "webFiles": web_files,
    }

    if exe_url and EXE_PATH.is_file():
        manifest["exe"] = {
            "version": app_version,
            "sha256": sha256_file(EXE_PATH),
            "size": EXE_PATH.stat().st_size,
            "url": exe_url,
        }

    manifest_path = update_dir / "latest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    readme = out_dir / "README.md"
    if not readme.is_file():
        readme.write_text(
            "# 终之空 · 属性价值计算器 在线更新源\n\n"
            "本仓库用于托管 `zzk-value-calc.exe` 的在线增量更新清单（`update/latest.json` 与 `update/web/`）。\n\n"
            "## 填写到客户端 `client-config.json` 的更新地址示例\n\n"
            "- **Gitee（国内直连推荐）**：`https://gitee.com/<你的用户名>/<仓库名>/raw/main/update/latest.json`\n"
            "- **GitHub（配 jsDelivr 镜像）**：`https://cdn.jsdelivr.net/gh/<你的用户名>/<仓库名>@main/update/latest.json`\n"
            "- **GitHub Raw**：`https://raw.githubusercontent.com/<你的用户名>/<仓库名>/main/update/latest.json`\n",
            encoding="utf-8",
        )
    return manifest_path


def main() -> None:
    app_ver = load_app_version()
    default_web_ver = datetime.now().strftime("%Y.%m.%d.%H%M")
    parser = argparse.ArgumentParser(description="生成终之空属性价值计算器增量更新清单")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="输出目录（独立 Git 仓库目录）")
    parser.add_argument("--app-version", default=app_ver, help="主程序版本号")
    parser.add_argument("--web-version", default=default_web_ver, help="前端资源版本号")
    parser.add_argument("--notes", default="增量更新", help="本次更新说明")
    parser.add_argument("--exe-url", default="", help="可选：新版 zzk-value-calc.exe 的直链（如 GitHub Release 资产链接）")
    args = parser.parse_args()

    manifest_path = publish(args.out, args.app_version, args.web_version, args.notes, args.exe_url)
    print(f"Manifest generated: {manifest_path}")


if __name__ == "__main__":
    main()
