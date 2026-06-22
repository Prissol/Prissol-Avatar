"""In-memory kiosk chat session state.

This is intentionally process-local and temporary. It helps JARVIS remember
pending choices during one customer session without storing personal data.
"""

from __future__ import annotations

from copy import deepcopy
from time import time
from typing import Any

MAX_MESSAGES = 8
SESSION_TTL_SECONDS = 60 * 60

_sessions: dict[str, dict[str, Any]] = {}


def _new_session() -> dict[str, Any]:
    return {
        "recent_messages": [],
        "pending_items": [],
        "missing_details": [],
        "updated_at": time(),
    }


def get_session(session_id: str | None) -> dict[str, Any]:
    key = session_id or "default"
    now = time()
    stale = [
        sid
        for sid, session in _sessions.items()
        if now - float(session.get("updated_at", 0)) > SESSION_TTL_SECONDS
    ]
    for sid in stale:
        _sessions.pop(sid, None)

    session = _sessions.setdefault(key, _new_session())
    session["updated_at"] = now
    return session


def remember_message(session: dict[str, Any], role: str, text: str) -> None:
    text = text.strip()
    if not text:
        return
    messages = session.setdefault("recent_messages", [])
    messages.append({"role": role, "text": text[:300]})
    del messages[:-MAX_MESSAGES]
    session["updated_at"] = time()


def set_pending_items(
    session: dict[str, Any],
    items: list[dict[str, Any]],
    missing_details: list[str],
) -> None:
    session["pending_items"] = [
        {
            "id": item["id"],
            "name": item["name"],
            "category": item["category"],
            "quantity": int(item.get("quantity", 1)),
            "size": item.get("size"),
        }
        for item in items
    ]
    session["missing_details"] = missing_details
    session["updated_at"] = time()


def clear_pending(session: dict[str, Any]) -> None:
    session["pending_items"] = []
    session["missing_details"] = []
    session["updated_at"] = time()


def snapshot(session: dict[str, Any]) -> dict[str, Any]:
    return {
        "recent_messages": deepcopy(session.get("recent_messages", [])),
        "pending_items": deepcopy(session.get("pending_items", [])),
        "missing_details": deepcopy(session.get("missing_details", [])),
    }


def describe_memory(session: dict[str, Any], cart_summary: str) -> str:
    pending = session.get("pending_items", [])
    if pending:
        pending_text = ", ".join(
            f"{item.get('quantity', 1)}x {item['name']}"
            + (f" ({item['size']})" if item.get("size") else "")
            for item in pending
        )
    else:
        pending_text = "No pending unclear items."

    recent = session.get("recent_messages", [])[-4:]
    recent_text = "; ".join(f"{m['role']}: {m['text']}" for m in recent) or "No recent messages."
    return f"Pending: {pending_text}\nCart: {cart_summary}\nRecent: {recent_text}"
