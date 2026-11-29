from __future__ import annotations

import ctypes
import sys

from .config import load_app_config
from .server import LocalAppServer
from .storage import StateStorage
from .updater import UpdateManager
from .window import launch_window


def _show_error_dialog(title: str, message: str) -> None:
    if sys.platform == "win32":
        try:
            ctypes.windll.user32.MessageBoxW(0, message, title, 0x10)
            return
        except Exception:
            pass
    print(f"[{title}] {message}", file=sys.stderr)


def run() -> int:
    config = load_app_config()
    if not (config.web_dir / "index.html").is_file():
        _show_error_dialog(
            config.title,
            f"未找到前端资源目录：\n{config.web_dir}\n\n请确认 web 文件夹与程序位于同一目录。",
        )
        return 1

    storage = StateStorage(config.state_file)
    updater = UpdateManager(config)
    server = LocalAppServer(config, storage, updater)
    try:
        url = server.start()
        updater.start_background_auto_check(delay_sec=1.5)
        launch_window(config, url)
        return 0
    except Exception as exc:
        _show_error_dialog(config.title, f"启动失败：\n{exc}")
        return 1
    finally:
        server.stop()


if __name__ == "__main__":
    raise SystemExit(run())
