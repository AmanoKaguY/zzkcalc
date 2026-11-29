from __future__ import annotations

import os
import webview

from .config import AppConfig


def launch_window(config: AppConfig, url: str) -> None:
    """Create and run the native Edge WebView2 desktop window."""
    # Ensure Edge WebView2 places its user data folder inside portable userdata/
    os.environ["WEBVIEW2_USER_DATA_FOLDER"] = str(config.webview_cache_dir)

    webview.create_window(
        title=config.title,
        url=url,
        width=config.width,
        height=config.height,
        min_size=(config.min_width, config.min_height),
        resizable=True,
        background_color="#060a12",
        text_select=True,
        zoomable=True,
    )

    webview.start(
        gui="edgechromium",
        debug=config.debug,
        private_mode=False,
        storage_path=str(config.webview_cache_dir),
    )
