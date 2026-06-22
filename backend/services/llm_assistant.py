"""LLM-powered JARVIS assistant — OpenAI, Ollama (Llama), or Groq + rule fallback."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from models.schemas import CartItem

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

logger = logging.getLogger(__name__)

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "jarvis_system.txt"
MENU_PATH = Path(__file__).resolve().parent.parent / "data" / "menu.json"

CATEGORY_IDS = ("pizzas", "sides", "drinks", "desserts")
CATEGORY_LABELS = {
    "pizzas": "Pizzas",
    "sides": "Sides",
    "drinks": "Drinks",
    "desserts": "Desserts",
}

_client = None
_client_cache_key: tuple[str, str | None, float] | None = None

PROVIDER_DEFAULTS = {
    "openai": {"model": "gpt-4o-mini", "base_url": None},
    "ollama": {"model": "llama3.2:3b", "base_url": "http://localhost:11434/v1"},
    "groq": {"model": "llama-3.1-8b-instant", "base_url": "https://api.groq.com/openai/v1"},
}


def _get_provider() -> str:
    return os.getenv("LLM_PROVIDER", "openai").strip().lower()


def _get_model(provider: str | None = None) -> str:
    provider = provider or _get_provider()
    explicit = os.getenv("LLM_MODEL") or os.getenv("OPENAI_MODEL")
    if explicit:
        return explicit
    return PROVIDER_DEFAULTS.get(provider, PROVIDER_DEFAULTS["openai"])["model"]


def _env_int(name: str, default: int, minimum: int, maximum: int) -> int:
    try:
        value = int(os.getenv(name, str(default)))
    except ValueError:
        return default
    return max(minimum, min(maximum, value))


def _env_float(name: str, default: float, minimum: float, maximum: float) -> float:
    try:
        value = float(os.getenv(name, str(default)))
    except ValueError:
        return default
    return max(minimum, min(maximum, value))


def _get_timeout_seconds() -> float:
    return _env_float("LLM_TIMEOUT_SECONDS", 8.0, 1.0, 30.0)


def _get_max_tokens() -> int:
    return _env_int("LLM_MAX_TOKENS", 180, 40, 500)


def is_llm_enabled() -> bool:
    if os.getenv("USE_LLM", "true").lower() in ("0", "false", "no", "off"):
        return False

    provider = _get_provider()
    if provider == "ollama":
        return True
    if provider == "groq":
        return bool(os.getenv("GROQ_API_KEY", "").strip() or os.getenv("OPENAI_API_KEY", "").strip())
    if provider == "openai":
        return bool(os.getenv("OPENAI_API_KEY", "").strip())
    return False


def llm_status() -> dict:
    enabled = is_llm_enabled()
    provider = _get_provider() if enabled else "rules"
    return {
        "llm_enabled": enabled,
        "llm_provider": provider if enabled else None,
        "llm_model": _get_model(provider) if enabled else None,
        "ai_engine": provider if enabled else "rules",
        "fallback_engine": "rules",
    }


def _get_client():
    global _client, _client_cache_key
    provider = _get_provider()
    timeout = _get_timeout_seconds()
    base_url: str | None = None

    if provider == "ollama":
        base_url = os.getenv("LLM_BASE_URL", PROVIDER_DEFAULTS["ollama"]["base_url"])
    elif provider == "groq":
        base_url = PROVIDER_DEFAULTS["groq"]["base_url"]

    cache_key = (provider, base_url, timeout)
    if _client is not None and _client_cache_key == cache_key:
        return _client

    from openai import OpenAI

    if provider == "ollama":
        _client = OpenAI(
            base_url=base_url,
            api_key=os.getenv("OPENAI_API_KEY", "ollama"),
            timeout=timeout,
        )
    elif provider == "groq":
        api_key = os.getenv("GROQ_API_KEY") or os.getenv("OPENAI_API_KEY")
        _client = OpenAI(
            base_url=base_url,
            api_key=api_key,
            timeout=timeout,
        )
    else:
        _client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"), timeout=timeout)

    _client_cache_key = cache_key
    return _client


def _format_price(price: float) -> str:
    return f"Rs {price:,.0f}"


def _load_menu_items() -> list[dict]:
    with open(MENU_PATH, encoding="utf-8") as f:
        data = json.load(f)
    items: list[dict] = []
    for category in data["categories"]:
        items.extend(category["items"])
    return items


def _menu_by_id(menu_items: list[dict]) -> dict[str, dict]:
    return {item["id"]: item for item in menu_items}


def _build_menu_catalog(menu_items: list[dict]) -> str:
    lines: list[str] = []
    for cat_id in CATEGORY_IDS:
        in_cat = [i for i in menu_items if i["category"] == cat_id]
        if not in_cat:
            continue
        lines.append(f"[{CATEGORY_LABELS[cat_id]}]")
        for item in in_cat:
            tags = ", ".join(item.get("tags", [])) or "none"
            sales = item.get("sales_count", 0)
            lines.append(
                f"  • id={item['id']} | {item['name']} | {_format_price(item['price'])} "
                f"| tags: {tags} | sales: {sales}\n"
                f"    {item['description']}"
            )
        lines.append("")
    return "\n".join(lines).strip()


def _build_cart_summary(cart: list[CartItem]) -> str:
    if not cart:
        return "Cart is empty."
    lines = []
    total = 0.0
    for item in cart:
        subtotal = item.price * item.quantity
        total += subtotal
        lines.append(f"  • {item.quantity}x {item.name} ({_format_price(item.price)} each)")
    lines.append(f"  Cart total: {_format_price(total)}")
    return "\n".join(lines)


def _build_memory_summary(memory: dict | None) -> str:
    if not memory:
        return "No prior session memory."

    pending = memory.get("pending_items") or []
    if pending:
        pending_text = ", ".join(
            f"{item.get('quantity', 1)}x {item.get('name', item.get('id', 'item'))}"
            + (f" ({item['size']})" if item.get("size") else "")
            for item in pending
        )
    else:
        pending_text = "none"

    missing = ", ".join(memory.get("missing_details") or []) or "none"
    recent = memory.get("recent_messages") or []
    recent_text = "\n".join(f"- {m.get('role')}: {m.get('text')}" for m in recent[-6:]) or "none"
    return f"Pending items: {pending_text}\nMissing details: {missing}\nRecent messages:\n{recent_text}"


def build_system_prompt(
    cart: list[CartItem],
    menu_items: list[dict] | None = None,
    memory: dict | None = None,
) -> str:
    template = PROMPT_PATH.read_text(encoding="utf-8")
    items = menu_items or _load_menu_items()
    prompt = (
        template.replace("{{CART_SUMMARY}}", _build_cart_summary(cart))
        .replace("{{MENU_CATALOG}}", _build_menu_catalog(items))
    )
    return (
        f"{prompt}\n\nSESSION MEMORY\n{_build_memory_summary(memory)}\n\n"
        "Use session memory only for this current kiosk customer. "
        "If details are missing, ask one short follow-up question. "
        "Do not invent menu items, prices, sizes, or offers."
    )


def _build_tools(menu_items: list[dict]) -> list[dict]:
    item_ids = [item["id"] for item in menu_items]
    return [
        {
            "type": "function",
            "function": {
                "name": "add_to_cart",
                "description": "Add a menu item to the customer's cart.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "item_id": {
                            "type": "string",
                            "enum": item_ids,
                            "description": "Exact menu item id from the catalog.",
                        },
                        "quantity": {
                            "type": "integer",
                            "minimum": 1,
                            "maximum": 10,
                            "description": "How many to add (default 1).",
                        },
                    },
                    "required": ["item_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "remove_from_cart",
                "description": "Remove a menu item from the customer's cart.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "item_id": {
                            "type": "string",
                            "enum": item_ids,
                            "description": "Exact menu item id to remove.",
                        },
                    },
                    "required": ["item_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "show_category",
                "description": "Open a menu category on the kiosk screen.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "category": {
                            "type": "string",
                            "enum": list(CATEGORY_IDS),
                            "description": "Category to display.",
                        },
                    },
                    "required": ["category"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "checkout",
                "description": "Start checkout for the current cart. Only call when cart has items.",
                "parameters": {"type": "object", "properties": {}},
            },
        },
    ]


def _action_from_tool(
    name: str,
    args: dict,
    menu_items: list[dict],
    cart: list[CartItem],
) -> tuple[str | None, dict | None]:
    by_id = _menu_by_id(menu_items)
    cart_ids = {i.id for i in cart}

    if name == "add_to_cart":
        item_id = args.get("item_id", "")
        item = by_id.get(item_id)
        if not item:
            return None, None
        qty = max(1, min(10, int(args.get("quantity", 1))))
        qty_label = f"{qty}x " if qty > 1 else ""
        return (
            f"{qty_label}{item['name']} added to your cart. Anything else?",
            {"type": "add_to_cart", "item": item, "quantity": qty},
        )

    if name == "remove_from_cart":
        item_id = args.get("item_id", "")
        item = by_id.get(item_id)
        if not item:
            return None, None
        if item_id not in cart_ids:
            return f"{item['name']} is not in your cart.", None
        return (
            f"{item['name']} has been removed from your cart.",
            {"type": "remove_from_cart", "item_id": item_id},
        )

    if name == "show_category":
        category = args.get("category", "")
        if category not in CATEGORY_IDS:
            return None, None
        in_cat = [i for i in menu_items if i["category"] == category]
        names = ", ".join(f"{i['name']} ({_format_price(i['price'])})" for i in in_cat[:6])
        extra = f", and {len(in_cat) - 6} more" if len(in_cat) > 6 else ""
        return (
            f"Here are our {CATEGORY_LABELS[category].lower()}: {names}{extra}. "
            "Just say the name to add one!",
            {"type": "show_category", "category": category},
        )

    if name == "checkout":
        if not cart:
            return "Your cart is empty. Tell me what you'd like to order first!", None
        return "Great! Starting checkout for you now...", {"type": "checkout"}

    return None, None


def try_llm_command(message: str, cart: list[CartItem], memory: dict | None = None) -> dict | None:
    """
    Process a customer message with an OpenAI-compatible LLM provider.
    Returns {reply, action} on success, or None to fall back to rule engine.
    """
    if not is_llm_enabled():
        return None

    message = message.strip()
    if not message:
        return None

    menu_items = _load_menu_items()
    system_prompt = build_system_prompt(cart, menu_items, memory)
    tools = _build_tools(menu_items)
    provider = _get_provider()
    model = _get_model(provider)

    try:
        client = _get_client()
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": message},
            ],
            tools=tools,
            tool_choice="auto",
            temperature=0.2,
            max_tokens=_get_max_tokens(),
        )
    except Exception as exc:
        logger.warning("%s LLM request failed: %s", provider, exc)
        return None

    choice = response.choices[0].message
    reply = (choice.content or "").strip()
    action: dict | None = None

    if choice.tool_calls:
        tool_call = choice.tool_calls[0]
        try:
            args = json.loads(tool_call.function.arguments or "{}")
        except json.JSONDecodeError:
            logger.warning("Invalid tool arguments from LLM")
            return None

        tool_reply, tool_action = _action_from_tool(
            tool_call.function.name,
            args,
            menu_items,
            cart,
        )
        if tool_reply is None and tool_action is None:
            return None
        if tool_reply:
            reply = tool_reply
        action = tool_action

    if not reply:
        return None

    return {"reply": reply, "action": action, "source": provider}
