"""In-memory kiosk chat session state.

This is intentionally process-local and temporary. It helps JARVIS remember
pending choices during one customer session without storing personal data.
"""

from __future__ import annotations

from copy import deepcopy
from time import time
from typing import Any

from services.buffer_memory import buffer_snapshot, is_buffer_enabled, max_buffer_turns

MAX_MESSAGES = 20
SESSION_TTL_SECONDS = 60 * 60

_sessions: dict[str, dict[str, Any]] = {}


def _new_session() -> dict[str, Any]:
    return {
        "recent_messages": [],
        "pending_items": [],
        "missing_details": [],
        "preferred_language": "ur_script",
        "customer_info": {
            "order_type": "",
            "name": "",
            "phone": "",
            "address": "",
            "landmark": "",
            "notes": "",
        },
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
    messages.append({"role": role, "text": text[:400]})
    buffer_limit = max(MAX_MESSAGES, max_buffer_turns() * 2 + 2)
    del messages[:-buffer_limit]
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


def update_customer_info(session: dict[str, Any], **fields: str) -> None:
    info = session.setdefault(
        "customer_info",
        {
            "order_type": "",
            "name": "",
            "phone": "",
            "address": "",
            "landmark": "",
            "notes": "",
        },
    )
    allowed = set(info.keys())
    for key, value in fields.items():
        if key not in allowed:
            continue
        text = str(value or "").strip()
        if text:
            info[key] = text[:400]
    session["updated_at"] = time()


def snapshot(session: dict[str, Any]) -> dict[str, Any]:
    base = {
        "recent_messages": deepcopy(session.get("recent_messages", [])),
        "pending_items": deepcopy(session.get("pending_items", [])),
        "missing_details": deepcopy(session.get("missing_details", [])),
        "preferred_language": session.get("preferred_language", "en"),
        "customer_info": deepcopy(session.get("customer_info", {})),
    }
    if is_buffer_enabled():
        base.update(buffer_snapshot(session))
    return base


def describe_memory(session: dict[str, Any], cart_summary: str) -> str:
    from services.language import say

    pending = session.get("pending_items", [])
    if pending:
        pending_text = ", ".join(
            f"{item.get('quantity', 1)}x {item['name']}"
            + (f" ({item['size']})" if item.get("size") else "")
            for item in pending
        )
    else:
        pending_text = say(
            session,
            "No pending unclear items.",
            "Koi pending item nahi.",
            "کوئی pending item نہیں۔",
        )

    recent = session.get("recent_messages", [])[-4:]
    recent_text = "; ".join(f"{m['role']}: {m['text']}" for m in recent) or say(
        session,
        "No recent messages.",
        "Koi recent message nahi.",
        "کوئی recent message نہیں۔",
    )

    return say(
        session,
        f"Pending: {pending_text}\nCart: {cart_summary}\nRecent: {recent_text}",
        f"Pending: {pending_text}\nCart: {cart_summary}\nRecent: {recent_text}",
        f"Pending: {pending_text}\nCart: {cart_summary}\nRecent: {recent_text}",
    )
