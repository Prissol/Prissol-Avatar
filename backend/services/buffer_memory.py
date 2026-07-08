"""Conversation buffer memory — rolling chat history for LLM context.

Stores the last N user/assistant turns per kiosk session and injects them
into LLM API calls so JARVIS remembers recent dialogue (follow-ups, clarifications).
"""

from __future__ import annotations

import os
from copy import deepcopy
from typing import Any

DEFAULT_MAX_TURNS = 6
DEFAULT_MAX_CHARS = 400


def is_buffer_enabled() -> bool:
    return os.getenv("MEMORY_BUFFER_ENABLED", "true").lower() in ("1", "true", "yes")


def max_buffer_turns() -> int:
    try:
        value = int(os.getenv("MEMORY_BUFFER_TURNS", str(DEFAULT_MAX_TURNS)))
    except ValueError:
        return DEFAULT_MAX_TURNS
    return max(1, min(20, value))


def max_message_chars() -> int:
    try:
        value = int(os.getenv("MEMORY_BUFFER_MAX_CHARS", str(DEFAULT_MAX_CHARS)))
    except ValueError:
        return DEFAULT_MAX_CHARS
    return max(80, min(800, value))


def _to_api_role(role: str) -> str:
    return "assistant" if role in ("ai", "assistant") else "user"


def _trim_history(messages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keep last N turns (user+assistant pairs)."""
    limit = max_buffer_turns() * 2
    return messages[-limit:]


def build_llm_messages(
    system_prompt: str,
    session: dict[str, Any],
    current_user_text: str,
    raw_current_message: str,
) -> list[dict[str, str]]:
    """Build OpenAI-compatible messages: system + buffer history + current user."""
    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]

    if not is_buffer_enabled():
        messages.append({"role": "user", "content": current_user_text})
        return messages

    history = _trim_history(session.get("recent_messages") or [])
    raw = raw_current_message.strip()

    # User message is stored before LLM call — avoid duplicating it in history.
    if history and history[-1].get("role") == "user":
        if history[-1].get("text", "").strip() == raw:
            history = history[:-1]

    char_limit = max_message_chars()
    for entry in history:
        text = str(entry.get("text", "")).strip()
        if not text:
            continue
        messages.append({
            "role": _to_api_role(str(entry.get("role", "user"))),
            "content": text[:char_limit],
        })

    messages.append({"role": "user", "content": current_user_text})
    return messages


def buffer_snapshot(session: dict[str, Any]) -> dict[str, Any]:
    recent = session.get("recent_messages") or []
    trimmed = _trim_history(recent)
    return {
        "buffer_enabled": is_buffer_enabled(),
        "buffer_max_turns": max_buffer_turns(),
        "buffer_message_count": len(trimmed),
        "buffer_messages": deepcopy(trimmed),
    }


def buffer_status() -> dict[str, Any]:
    return {
        "memory_buffer_enabled": is_buffer_enabled(),
        "memory_buffer_turns": max_buffer_turns(),
        "memory_buffer_max_chars": max_message_chars(),
    }
