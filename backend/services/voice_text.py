"""Plain-text cleanup for voice kiosk — no markdown spoken aloud."""

from __future__ import annotations

import re

_BOLD_RE = re.compile(r"\*\*(.+?)\*\*", re.DOTALL)
_ITALIC_RE = re.compile(r"(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)", re.DOTALL)
_UNDER_RE = re.compile(r"__(.+?)__", re.DOTALL)
_CODE_RE = re.compile(r"`([^`]+)`")
_HEADER_RE = re.compile(r"^#+\s*", re.MULTILINE)
_BULLET_RE = re.compile(r"^\s*[-*•]\s+", re.MULTILINE)
_NUMBERED_RE = re.compile(r"^\s*\d+\.\s+", re.MULTILINE)
_URDU_SCRIPT_RE = re.compile(r"[\u0600-\u06FF]")


def _choice_joiner(language: str | None, text: str) -> str:
    """Slash must never be spoken — use یا / or based on language."""
    key = (language or "").strip().lower()
    if key in ("ur_script", "ur_roman") or _URDU_SCRIPT_RE.search(text or ""):
        return " یا "
    return " or "


def strip_markdown_for_voice(text: str, language: str | None = None) -> str:
    """Remove markdown so TTS never says 'asterisk' or reads formatting symbols."""
    out = (text or "").strip()
    if not out:
        return ""

    joiner = _choice_joiner(language, out)

    out = _BOLD_RE.sub(r"\1", out)
    out = _ITALIC_RE.sub(r"\1", out)
    out = _UNDER_RE.sub(r"\1", out)
    out = _CODE_RE.sub(r"\1", out)
    out = _HEADER_RE.sub("", out)
    out = _BULLET_RE.sub("", out)
    out = _NUMBERED_RE.sub("", out)
    out = out.replace("*", "").replace("_", " ")
    out = out.replace(" — ", ", ").replace(" – ", ", ")
    # TTS reads "/" as "slash" — speak choice lists as یا / or (boy & girl)
    out = re.sub(r"\s*/\s*", joiner, out)
    out = out.replace("\\", " ")
    out = out.replace("|", joiner)
    out = re.sub(r"(یا\s*){2,}", "یا ", out)
    out = re.sub(r"(?:\bor\b\s*){2,}", "or ", out, flags=re.IGNORECASE)
    out = re.sub(r"\s+", " ", out)
    return out.strip()


def shorten_list_reply_for_voice(text: str, max_items: int = 3) -> str:
    """If reply is a long numbered/bullet list, keep first items + screen hint."""
    if len(text) <= 220:
        return text

    parts = re.split(r"(?<=[.!?])\s+", text)
    if len(parts) <= 2:
        return text

    intro = parts[0]
    rest = " ".join(parts[1:])
    if len(rest) > 120 and ("Rs" in rest or "rupees" in rest.lower() or "روپے" in rest):
        return f"{intro} Check the screen for full menu and prices."
    return text
