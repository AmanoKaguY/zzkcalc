from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any


class StateStorage:
    """Thread-safe atomic JSON persistence in userdata/state.json."""

    def __init__(self, state_file: Path) -> None:
        self._state_file = state_file
        self._lock = threading.Lock()

    def load(self) -> dict[str, Any] | None:
        with self._lock:
            if not self._state_file.is_file():
                return None
            try:
                data = json.loads(self._state_file.read_text(encoding="utf-8"))
                return data if isinstance(data, dict) else None
            except Exception:
                return None

    def save(self, state: dict[str, Any]) -> None:
        if not isinstance(state, dict):
            raise ValueError("state must be a JSON object")
        with self._lock:
            self._state_file.parent.mkdir(parents=True, exist_ok=True)
            tmp_path = self._state_file.with_suffix(".json.tmp")
            payload = json.dumps(state, ensure_ascii=False, indent=2)
            tmp_path.write_text(payload, encoding="utf-8")
            os.replace(tmp_path, self._state_file)
