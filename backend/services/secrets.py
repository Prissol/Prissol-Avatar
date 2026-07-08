"""Load API keys from .env or backend/.txt (local dev convenience)."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
KEY_FILE = BACKEND_DIR / ".txt"


def _read_key_file() -> str | None:
    if not KEY_FILE.is_file():
        return None
    for line in KEY_FILE.read_text(encoding="utf-8").splitlines():
        candidate = line.strip()
        if candidate.startswith("sk-"):
            return candidate
    return None


def ensure_openai_api_key() -> str | None:
    """Return a valid OpenAI key from env or .txt and sync into os.environ."""
    key = os.getenv("OPENAI_API_KEY", "").strip()
    if key.startswith("sk-"):
        return key

    file_key = _read_key_file()
    if file_key:
        os.environ["OPENAI_API_KEY"] = file_key
        return file_key

    return None


def openai_key_configured() -> bool:
    return bool(ensure_openai_api_key())
