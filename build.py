"""Build portable Windows desktop package for 终之空 · 属性价值计算器."""
from __future__ import annotations

import shutil
import struct
import subprocess
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
WORKSPACE_ROOT = ROOT.parent.parent
RELEASE_DIR = WORKSPACE_ROOT / "ZZKValueCalc"
BUILD_DIR = ROOT / "build"
DIST_DIR = ROOT / "dist"
ASSETS_DIR = ROOT / "assets"
EXE_NAME = "zzk-value-calc"


def _png_chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def _generate_ico(dest: Path, size: int = 64) -> Path:
    """Generate a crisp rounded-square teal-indigo PNG-in-ICO without Pillow."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    rows = bytearray()
    radius = size * 0.24
    for y in range(size):
        rows.append(0)  # PNG filter type 0
        for x in range(size):
            # Rounded square mask
            dx = max(radius - x, 0.0, x - (size - 1 - radius))
            dy = max(radius - y, 0.0, y - (size - 1 - radius))
            dist = (dx * dx + dy * dy) ** 0.5
            alpha = 255 if dist <= radius else (max(0, int((radius + 1.2 - dist) * 212)) if dist < radius + 1.2 else 0)

            t = (x + y) / (2.0 * (size - 1))
            # Gradient from #7ff5e0 -> #5eead4 -> #818cf8
            if t < 0.5:
                u = t * 2.0
                r = int(0x7F + (0x5E - 0x7F) * u)
                g = int(0xF5 + (0xEA - 0xF5) * u)
                b = int(0xE0 + (0xD4 - 0xE0) * u)
            else:
                u = (t - 0.5) * 2.0
                r = int(0x5E + (0x81 - 0x5E) * u)
                g = int(0xEA + (0x8C - 0xEA) * u)
                b = int(0xD4 + (0xF8 - 0xD4) * u)

            # Inner subtle dark diamond emblem for visual crispness
            cx = abs(x - (size - 1) / 2.0)
            cy = abs(y - (size - 1) / 2.0)
            if 10 <= cx + cy <= 16:
                r, g, b = 3, 16, 24
            elif cx + cy < 7:
                r, g, b = 3, 16, 24

            rows.extend((r, g, b, alpha))

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", zlib.compress(bytes(rows), level=9))
        + _png_chunk(b"IEND", b"")
    )

    # Single-entry ICO header containing PNG image data
    ico_header = struct.pack("<HHH", 0, 1, 1)
    ico_entry = struct.pack(
        "<BBBBHHII",
        size if size < 256 else 0,
        size if size < 256 else 0,
        0,
        0,
        1,
        32,
        len(png_bytes),
        6 + 16,
    )
    dest.write_bytes(ico_header + ico_entry + png_bytes)
    return dest


def build() -> None:
    ico_path = _generate_ico(ASSETS_DIR / "app.ico", size=64)

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onefile",
        "--windowed",
        "--name",
        EXE_NAME,
        "--icon",
        str(ico_path),
        "--distpath",
        str(DIST_DIR),
        "--workpath",
        str(BUILD_DIR),
        "--specpath",
        str(BUILD_DIR),
        "--add-data",
        f"{ROOT / 'web'};web",
        "--collect-all",
        "webview",
        "--collect-all",
        "clr_loader",
        "--collect-all",
        "pythonnet",
        str(ROOT / "run_app.py"),
    ]
    print("Running:", " ".join(cmd))
    subprocess.run(cmd, cwd=str(ROOT), check=True)

    exe_src = DIST_DIR / f"{EXE_NAME}.exe"
    if not exe_src.is_file():
        raise FileNotFoundError(f"Expected built exe at {exe_src}")

    # Assemble portable release directory (preserve userdata/ and user update URLs if already set)
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(exe_src, RELEASE_DIR / f"{EXE_NAME}.exe")
    shutil.copy2(ROOT / "使用说明.txt", RELEASE_DIR / "使用说明.txt")

    import json
    src_cfg = json.loads((ROOT / "client-config.json").read_text(encoding="utf-8"))
    dst_cfg_path = RELEASE_DIR / "client-config.json"
    if dst_cfg_path.is_file():
        try:
            old_cfg = json.loads(dst_cfg_path.read_text(encoding="utf-8"))
            for keep_key in ("updateManifestUrl", "updateMirrorUrls", "autoCheckUpdate"):
                if keep_key in old_cfg and old_cfg[keep_key]:
                    src_cfg[keep_key] = old_cfg[keep_key]
        except Exception:
            pass
    dst_cfg_path.write_text(json.dumps(src_cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    web_dst = RELEASE_DIR / "web"
    if web_dst.exists():
        shutil.rmtree(web_dst)
    shutil.copytree(ROOT / "web", web_dst)

    userdata_dir = RELEASE_DIR / "userdata"
    userdata_dir.mkdir(parents=True, exist_ok=True)
    state_json = userdata_dir / "state.json"
    if not state_json.is_file():
        state_json.write_text("{}\n", encoding="utf-8")

    print(f"\nPortable release ready at: {RELEASE_DIR}")


if __name__ == "__main__":
    build()
