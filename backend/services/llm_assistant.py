"""LLM-powered JARVIS assistant — OpenAI, Ollama (Llama), or Groq + rule fallback."""

from __future__ import annotations

import json
import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from models.schemas import CartItem
from services.buffer_memory import buffer_status, build_llm_messages
from services.secrets import ensure_openai_api_key, openai_key_configured

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
ensure_openai_api_key()

logger = logging.getLogger(__name__)

PROMPT_PATH = Path(__file__).resolve().parent.parent / "prompts" / "jarvis_system.txt"
PIZZA_KNOWLEDGE_PATH = Path(__file__).resolve().parent.parent / "data" / "pizza_knowledge.txt"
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
    "ollama": {"model": "llama3.1:latest", "base_url": "http://localhost:11434/v1"},
    "groq": {"model": "llama-3.1-8b-instant", "base_url": "https://api.groq.com/openai/v1"},
}

# Recommended local upgrades (run: ollama pull llama3.2:3b)
OLLAMA_RECOMMENDED = ("llama3.2:3b", "qwen2.5:3b", "gemma3:1b")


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
    return _env_float("LLM_TIMEOUT_SECONDS", 10.0, 1.0, 30.0)


def _get_max_tokens() -> int:
    return _env_int("LLM_MAX_TOKENS", 150, 40, 500)


def _ollama_reachable() -> bool:
    import urllib.error
    import urllib.request

    base = os.getenv("LLM_BASE_URL", PROVIDER_DEFAULTS["ollama"]["base_url"] or "").rstrip("/")
    tags_url = base.replace("/v1", "") + "/api/tags"
    try:
        with urllib.request.urlopen(tags_url, timeout=3) as response:
            return response.status == 200
    except (urllib.error.URLError, TimeoutError, OSError):
        return False


def _provider_has_credentials(provider: str) -> bool:
    if provider == "ollama":
        return _ollama_reachable()
    if provider == "groq":
        return bool(os.getenv("GROQ_API_KEY", "").strip())
    if provider == "openai":
        return openai_key_configured()
    return False


def _provider_chain() -> list[tuple[str, str]]:
    """Primary LLM first, then optional cloud/local fallback."""
    primary = _get_provider()
    chain: list[tuple[str, str]] = []

    if primary == "auto":
        if _provider_has_credentials("ollama"):
            chain.append(("ollama", _get_model("ollama")))
        if _provider_has_credentials("groq"):
            fb = os.getenv("LLM_FALLBACK_MODEL", PROVIDER_DEFAULTS["groq"]["model"])
            chain.append(("groq", fb))
        if _provider_has_credentials("openai"):
            chain.append(("openai", _get_model("openai")))
        return chain

    if _provider_has_credentials(primary):
        chain.append((primary, _get_model(primary)))

    fallback = os.getenv("LLM_FALLBACK_PROVIDER", "").strip().lower()
    if fallback and fallback != primary and _provider_has_credentials(fallback):
        fb_model = os.getenv("LLM_FALLBACK_MODEL") or PROVIDER_DEFAULTS.get(fallback, {}).get("model")
        if fb_model:
            chain.append((fallback, fb_model))

    return chain


def is_llm_enabled() -> bool:
    if os.getenv("USE_LLM", "true").lower() in ("0", "false", "no", "off"):
        return False
    return len(_provider_chain()) > 0


def llm_status() -> dict:
    enabled = is_llm_enabled()
    chain = _provider_chain()
    primary = chain[0] if chain else None
    fallback = chain[1] if len(chain) > 1 else None
    provider = primary[0] if primary else "rules"
    return {
        "llm_enabled": enabled,
        "llm_provider": provider if enabled else None,
        "llm_model": primary[1] if primary else None,
        "llm_fallback_provider": fallback[0] if fallback else None,
        "llm_fallback_model": fallback[1] if fallback else None,
        "llm_mode": os.getenv("LLM_MODE", "smart"),
        "ai_engine": provider if enabled else "rules",
        "fallback_engine": "rules",
        "engines": {
            "rules": "Primary — menu, cart, checkout, Urdu/English commands",
            "ollama": "Backup AI — local free model on your PC",
            "groq": "Cloud backup — fast free tier (needs GROQ_API_KEY)",
            "openai": "Cloud paid — best quality (needs OPENAI_API_KEY)",
        },
        **buffer_status(),
        "openai_key_configured": openai_key_configured(),
    }


def _get_client_for_provider(provider: str):
    global _client, _client_cache_key
    timeout = _get_timeout_seconds()
    base_url: str | None = None

    if provider == "ollama":
        base_url = os.getenv("LLM_BASE_URL", PROVIDER_DEFAULTS["ollama"]["base_url"])
    elif provider == "groq":
        base_url = PROVIDER_DEFAULTS["groq"]["base_url"]

    cache_key = (provider, base_url, timeout)
    if _client is not None and _client_cache_key == cache_key and provider == _get_provider():
        return _client

    from openai import OpenAI

    if provider == "ollama":
        client = OpenAI(
            base_url=base_url,
            api_key=os.getenv("OPENAI_API_KEY", "ollama"),
            timeout=timeout,
        )
    elif provider == "groq":
        api_key = os.getenv("GROQ_API_KEY", "")
        client = OpenAI(base_url=base_url, api_key=api_key, timeout=timeout)
    else:
        api_key = ensure_openai_api_key() or ""
        client = OpenAI(api_key=api_key, timeout=timeout)

    if provider == _get_provider():
        _client = client
        _client_cache_key = cache_key
    return client


def _get_client():
    return _get_client_for_provider(_get_provider())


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
    buffer_turns = memory.get("buffer_max_turns") or 6
    recent_text = (
        "\n".join(f"- {m.get('role')}: {m.get('text')}" for m in recent[-buffer_turns * 2 :])
        or "none"
    )
    preferred = memory.get("preferred_language") or "ur_script"
    lang_label = {
        "en": "English",
        "ur_script": "Urdu (اردو)",
        "ur_roman": "Roman Urdu",
    }.get(preferred, preferred)
    buffer_note = ""
    if memory.get("buffer_enabled"):
        buffer_note = (
            f"\nConversation buffer: last {memory.get('buffer_max_turns', 6)} turns "
            f"({memory.get('buffer_message_count', len(recent))} messages) also sent as chat history."
        )

    info = memory.get("customer_info") or {}
    info_lines = []
    for key, label in (
        ("order_type", "Order type"),
        ("name", "Name"),
        ("phone", "Phone"),
        ("address", "Address"),
        ("landmark", "Landmark"),
        ("notes", "Notes"),
    ):
        val = str(info.get(key, "") or "").strip()
        if val:
            info_lines.append(f"  • {label}: {val}")
    customer_block = "\n".join(info_lines) if info_lines else "  (not collected yet — ask if delivery)"

    return (
        f"Customer UI language (MUST reply in this): {lang_label}\n"
        f"Customer / delivery info:\n{customer_block}\n"
        f"Pending items: {pending_text}\nMissing details: {missing}\n"
        f"Recent messages:\n{recent_text}{buffer_note}"
    )


def build_system_prompt(
    cart: list[CartItem],
    menu_items: list[dict] | None = None,
    memory: dict | None = None,
    session: dict | None = None,
) -> str:
    from services.language import language_instruction

    template = PROMPT_PATH.read_text(encoding="utf-8")
    pizza_facts = ""
    if PIZZA_KNOWLEDGE_PATH.is_file():
        pizza_facts = PIZZA_KNOWLEDGE_PATH.read_text(encoding="utf-8")
    items = menu_items or _load_menu_items()
    prompt = (
        template.replace("{{CART_SUMMARY}}", _build_cart_summary(cart))
        .replace("{{MENU_CATALOG}}", _build_menu_catalog(items))
        .replace("{{PIZZA_KNOWLEDGE}}", pizza_facts or "See menu catalog.")
    )
    lang_session = session or {"preferred_language": (memory or {}).get("preferred_language", "en")}
    return (
        f"{prompt}\n\nSESSION MEMORY\n{_build_memory_summary(memory)}\n\n"
        "You are the PRIMARY order-taking agent. Reply naturally — never irrelevant rule text. "
        "Collect name, phone, address for delivery when needed. Remember from session memory. "
        "If details are missing, ask one short follow-up. "
        "Do not invent menu items, prices, sizes, or offers.\n"
        f"{language_instruction(lang_session)}"
    )


def _build_tools(menu_items: list[dict]) -> list[dict]:
    item_ids = [item["id"] for item in menu_items]
    return [
        {
            "type": "function",
            "function": {
                "name": "add_to_cart",
                "description": (
                    "Add a menu item to cart. For PIZZAS: size (small/medium/large) is REQUIRED — "
                    "ask customer first if not confirmed."
                ),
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
                        "size": {
                            "type": "string",
                            "enum": ["small", "medium", "large"],
                            "description": "Required for pizzas. Ask customer before calling.",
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
                "description": (
                    "Remove an item completely from cart (delete entire line). "
                    "Do NOT use for 'kam kar do' / one less / reduce quantity — use update_cart_quantity instead."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "item_id": {
                            "type": "string",
                            "enum": item_ids,
                            "description": "Exact menu item id to remove completely.",
                        },
                    },
                    "required": ["item_id"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "update_cart_quantity",
                "description": (
                    "Change quantity of an item already in cart (increase or decrease). "
                    "Use when customer says kam kar do, ek kam, one less, zyada, ek aur, set quantity to 2, etc. "
                    "Minimum quantity is 1 — do not delete the item unless they ask to remove it completely."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "item_id": {
                            "type": "string",
                            "enum": item_ids,
                            "description": "Item already in cart.",
                        },
                        "quantity": {
                            "type": "integer",
                            "minimum": 1,
                            "maximum": 10,
                            "description": "New total quantity for this item (not delta).",
                        },
                    },
                    "required": ["item_id", "quantity"],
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
                "name": "save_customer_info",
                "description": (
                    "Save customer delivery/pickup details when they provide them. "
                    "Call whenever name, phone, address, order type, landmark, or notes are given."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "order_type": {
                            "type": "string",
                            "enum": ["delivery", "pickup", "kiosk"],
                            "description": "How the customer wants the order.",
                        },
                        "name": {"type": "string", "description": "Customer full name."},
                        "phone": {"type": "string", "description": "Mobile number for order confirmation."},
                        "address": {
                            "type": "string",
                            "description": "Full delivery address (house, street, area, city).",
                        },
                        "landmark": {"type": "string", "description": "Nearby landmark for delivery."},
                        "notes": {
                            "type": "string",
                            "description": "Special instructions (extra spicy, ring bell, etc.).",
                        },
                    },
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "checkout",
                "description": (
                    "IMMEDIATELY start checkout when customer says order done / checkout / pay / bill "
                    "in English OR Urdu (Roman or Urdu script: آرڈر مکمل، چیک آؤٹ، بل). "
                    "Only when cart has items."
                ),
                "parameters": {"type": "object", "properties": {}},
            },
        },
    ]


def _action_from_tool(
    name: str,
    args: dict,
    menu_items: list[dict],
    cart: list[CartItem],
    session: dict | None = None,
) -> tuple[str | None, dict | None]:
    from services.language import say

    sess = session or {"preferred_language": "en"}
    by_id = _menu_by_id(menu_items)
    cart_ids = {i.id for i in cart}

    if name == "add_to_cart":
        item_id = args.get("item_id", "")
        item = by_id.get(item_id)
        if not item:
            return None, None
        qty = max(1, min(10, int(args.get("quantity", 1))))
        size = args.get("size")
        if item.get("category") == "pizzas":
            from services.ai_assistant import _pizza_add_or_defer

            size_msg = f" {size}" if size else ""
            result = _pizza_add_or_defer(item, qty, size_msg.strip(), sess)
            return result.get("reply"), result.get("action")

        qty_label = f"{qty}x " if qty > 1 else ""
        name_label = item["name"]
        return (
            say(
                sess,
                f"{qty_label}{name_label} added to your cart. Anything else?",
                f"Ji! {qty_label}{name_label} cart mein add ho gaya. Aur kuch chahiye?",
                f"جی! {qty_label}{name_label} کارٹ میں شامل ہو گیا۔ اور کچھ چاہیے؟",
            ),
            {"type": "add_to_cart", "item": item, "quantity": qty},
        )

    if name == "remove_from_cart":
        item_id = args.get("item_id", "")
        item = by_id.get(item_id)
        if not item:
            return None, None
        name_label = item["name"]
        if item_id not in cart_ids:
            return (
                say(
                    sess,
                    f"{name_label} is not in your cart.",
                    f"{name_label} aap ke cart mein nahi hai.",
                    f"{name_label} آپ کے کارٹ میں نہیں ہے۔",
                ),
                None,
            )
        return (
            say(
                sess,
                f"{name_label} has been removed from your cart.",
                f"Theek hai, {name_label} cart se hata diya.",
                f"ٹھیک ہے، {name_label} کارٹ سے ہٹا دیا۔",
            ),
            {"type": "remove_from_cart", "item_id": item_id},
        )

    if name == "update_cart_quantity":
        item_id = args.get("item_id", "")
        item = by_id.get(item_id)
        if not item:
            return None, None
        name_label = item["name"]
        if item_id not in cart_ids:
            return (
                say(
                    sess,
                    f"{name_label} is not in your cart.",
                    f"{name_label} aap ke cart mein nahi hai.",
                    f"{name_label} آپ کے کارٹ میں نہیں ہے۔",
                ),
                None,
            )
        qty = max(1, min(10, int(args.get("quantity", 1))))
        return (
            say(
                sess,
                f"Updated {name_label} to {qty} in your cart.",
                f"Theek hai, {name_label} ki quantity {qty} kar di.",
                f"ٹھیک ہے، {name_label} کی quantity {qty} کر دی۔",
            ),
            {"type": "set_cart_quantity", "item_id": item_id, "quantity": qty},
        )

    if name == "show_category":
        category = args.get("category", "")
        if category not in CATEGORY_IDS:
            return None, None
        in_cat = [i for i in menu_items if i["category"] == category]
        names = ", ".join(f"{i['name']} ({_format_price(i['price'])})" for i in in_cat[:4])
        extra = f", aur {len(in_cat) - 4} aur" if len(in_cat) > 4 else ""
        cat_en = CATEGORY_LABELS[category].lower()
        cat_ur = {"pizzas": "Pizzas", "sides": "Sides", "drinks": "Drinks", "desserts": "Desserts"}.get(category, category)
        return (
            say(
                sess,
                f"Here are our {cat_en}: {names}{extra}. Say a name to add it!",
                f"Yeh hain hamare {cat_ur}: {names}{extra}. Naam bolen, add kar dunga!",
                f"یہ ہیں ہمارے {cat_ur}: {names}{extra}۔ نام بولیں، شامل کر دوں گا!",
            ),
            {"type": "show_category", "category": category},
        )

    if name == "save_customer_info":
        from services.session_memory import update_customer_info

        if session is not None:
            fields = {k: v for k, v in args.items() if v}
            if fields:
                update_customer_info(session, **fields)
        saved = ", ".join(f"{k}" for k, v in args.items() if v) or "details"
        return (
            say(
                sess,
                "Got it, I've noted your details.",
                "Theek hai, aap ki details save ho gayi.",
                "ٹھیک ہے، آپ کی details محفوظ ہو گئیں۔",
            ),
            {"type": "save_customer_info", "fields": list(args.keys())},
        )

    if name == "checkout":
        if not cart:
            return (
                say(
                    sess,
                    "Your cart is empty. Tell me what you'd like to order first!",
                    "Aap ka cart khali hai. Pehle kuch order karein.",
                    "آپ کا کارٹ خالی ہے۔ پہلے کچھ آرڈر کریں۔",
                ),
                None,
            )
        return (
            say(
                sess,
                "Done! Proceeding to checkout now.",
                "Theek hai! Order complete — checkout ho raha hai.",
                "ٹھیک ہے! آرڈر مکمل — چیک آؤٹ ہو رہا ہے۔",
            ),
            {"type": "checkout"},
        )

    return None, None


def _is_small_local_model(model: str) -> bool:
    name = model.lower()
    if any(
        x in name
        for x in ("llama3.1", "llama3.2", "llama3:8b", "qwen2.5", "mistral", ":7b", ":8b", ":3b")
    ):
        return False
    return any(tag in name for tag in ("1b", ":1b", "2b", ":2b", "phi", "gemma"))


def _call_llm_provider(
    provider: str,
    model: str,
    messages: list[dict[str, str]],
    tools: list[dict] | None,
    *,
    retries: int = 0,
) -> dict | None:
    temperature = 0.15 if provider == "openai" else 0.2
    last_exc: Exception | None = None

    for attempt in range(retries + 1):
        try:
            client = _get_client_for_provider(provider)
            request: dict = {
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": _get_max_tokens(),
            }
            if tools:
                request["tools"] = tools
                request["tool_choice"] = "auto"

            response = client.chat.completions.create(**request)
        except Exception as exc:
            last_exc = exc
            if attempt < retries:
                logger.warning(
                    "%s LLM retry %d/%d (%s): %s",
                    provider,
                    attempt + 1,
                    retries,
                    model,
                    exc,
                )
                continue
            logger.warning("%s LLM request failed (%s): %s", provider, model, exc)
            return None

        choice = response.choices[0].message
        return {
            "reply": (choice.content or "").strip(),
            "tool_calls": choice.tool_calls,
            "source": provider,
        }

    if last_exc:
        logger.warning("%s LLM request failed (%s): %s", provider, model, last_exc)
    return None


def try_llm_command(
    message: str,
    cart: list[CartItem],
    memory: dict | None = None,
    session: dict | None = None,
) -> dict | None:
    """
    Process a customer message with an OpenAI-compatible LLM provider.
    Tries primary provider, then fallback provider if configured.
    Returns {reply, action} on success, or None to fall back to rule engine.
    """
    if not is_llm_enabled():
        return None

    message = message.strip()
    if not message:
        return None

    menu_items = _load_menu_items()
    system_prompt = build_system_prompt(cart, menu_items, memory, session)
    tools = _build_tools(menu_items)
    preferred = (session or {}).get("preferred_language", "en")
    user_content = (
        f"[Customer selected UI language: {preferred}] "
        f"Listen carefully, understand intent, reply in that language only.\n\n"
        f"{message}"
    )
    chat_session = session or {}
    llm_messages = build_llm_messages(
        system_prompt=system_prompt,
        session=chat_session,
        current_user_text=user_content,
        raw_current_message=message,
    )

    llm_response: dict | None = None
    for provider, model in _provider_chain():
        use_tools = provider == "openai" or not (
            provider == "ollama" and _is_small_local_model(model)
        )
        openai_retries = 0
        llm_response = _call_llm_provider(
            provider,
            model,
            llm_messages,
            tools if use_tools else None,
            retries=openai_retries,
        )
        if llm_response and (llm_response.get("reply") or llm_response.get("tool_calls")):
            logger.info(
                "LLM responded via %s / %s (tools=%s, history=%d msgs)",
                provider,
                model,
                use_tools,
                len(llm_messages) - 1,
            )
            break
        # Small local models often fail tool calls — retry plain text once.
        if provider == "ollama" and use_tools:
            llm_response = _call_llm_provider(provider, model, llm_messages, None)
            if llm_response and llm_response.get("reply"):
                logger.info("LLM text-only fallback via %s / %s", provider, model)
                break
        llm_response = None

    if not llm_response:
        return None

    reply = llm_response.get("reply", "")
    action: dict | None = None
    source = llm_response.get("source", _get_provider())
    tool_calls = llm_response.get("tool_calls")

    if tool_calls:
        tool_call = tool_calls[0]
        try:
            args = json.loads(tool_call.function.arguments or "{}")
        except json.JSONDecodeError:
            logger.warning("Invalid tool arguments from LLM — using text reply if available")
            if not reply:
                return None
            args = None

        if args is not None:
            tool_reply, tool_action = _action_from_tool(
                tool_call.function.name,
                args,
                menu_items,
                cart,
                session,
            )
            if tool_reply is None and tool_action is None and not reply:
                return None
            if tool_reply:
                reply = tool_reply
            action = tool_action

    if not reply:
        return None

    return {"reply": reply, "action": action, "source": source}
