"""Smart kiosk AI assistant — handles natural language, typos, and full menu knowledge."""

from __future__ import annotations

import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from pathlib import Path

from models.schemas import CartItem
from services.session_memory import (
    clear_pending,
    describe_memory,
    get_session,
    remember_message,
    set_pending_items,
    snapshot,
)

MENU_PATH = Path(__file__).resolve().parent.parent / "data" / "menu.json"
_llm_executor = ThreadPoolExecutor(max_workers=2)

CATEGORY_LABELS = {
    "pizzas": "Pizzas",
    "sides": "Sides",
    "drinks": "Drinks",
    "desserts": "Desserts",
}
SKIP_ITEM_KEYWORDS = {"pizza", "pizzas", "drink", "drinks", "side", "sides", "dessert", "desserts"}

# Includes common typos and voice-transcription mistakes
CATEGORY_ALIASES: dict[str, list[str]] = {
    "pizzas": ["pizza", "pizzas", "pizzay", "piza", "pizz"],
    "sides": ["side", "sides", "saides", "starter", "starters", "appetizer", "appetizers", "snack", "snacks"],
    "drinks": ["drink", "drinks", "beverage", "beverages", "cold drink", "soda", "sodas", "pepsi", "cola"],
    "desserts": [
        "dessert", "desserts", "desert", "deserts", "desarte", "desart",
        "sweet", "sweets", "meetha", "meethay", "pudding", "cake", "cakes",
    ],
}

MENU_QUERY_WORDS = [
    "what do you have", "what have you got", "what's available", "what is available",
    "do you have", "do you sell", "do you serve", "can i get", "can i have",
    "what are", "what is in", "what kind of", "what types of", "what options",
    "tell me about", "show me", "list", "options", "available", "menu",
    "what's on", "what is on", "anything in", "got any", "have any",
    "in dessert", "in desert", "in pizza", "in drink", "in side",
]

ADD_WORDS = [
    "add", "get me", "give me", "i want", "i'll have", "i would like",
    "order", "put", "dal do", "daal do", "dalo", "daalo", "kardo", "kar do",
    "krdo", "kr do", "le lo", "lelo", "chahiye", "mangwao",
]
REMOVE_WORDS = [
    "remove", "delete", "take off", "cancel", "hata", "hatao", "hata do",
    "nikal", "nikalo", "nikal do",
]
SHOW_WORDS = ["show", "display", "open", "dikhao", "dikha", "dekhao", "kholo", "batao"]
CHECKOUT_WORDS = ["checkout", "check out", "pay", "bill", "payment", "confirm order", "place order"]
CART_WORDS = [
    "my cart", "what's in my cart", "cart total", "how much is my order",
    "cart dikhao", "cart mein kya", "total kitna", "kitne paise", "kitna bill",
]
GREETING_WORDS = ["hello", "hi", "hey", "good morning", "good evening", "salam", "assalam"]
PRICE_WORDS = ["how much", "price", "cost", "how expensive", "kitne ka", "kitnay ka"]
SIZE_ALIASES = {
    "small": ["small", "chota", "choti", "chota wala"],
    "medium": ["medium", "regular", "normal", "medium wala"],
    "large": ["large", "big", "bara", "bari", "large wala"],
}
RECOMMEND_WORDS = [
    "recommend", "suggest", "suggestion", "best", "popular", "famous", "top",
    "bestseller", "best seller", "favorite", "favourite", "pick for me",
]
HELP_WORDS = ["help", "what can you do", "how does this work", "how to order", "commands"]
MEMORY_QUERY_WORDS = [
    "maine kya bola", "main ne kya bola", "meine kya bola", "what did i say",
    "mera order kya", "meri order kya", "what is my order", "kya order hai",
]
STOP_WORDS = [
    "stop", "stop speaking", "be quiet", "quiet", "pause",
    "bas", "band karo", "ruk jao", "ruk ja", "khamosh",
]
RUDE_STOP_WORDS = ["shut up", "shutup", "chup", "chup karo", "chup ho jao"]
UNAVAILABLE_ALTERNATIVES = {
    "biryani": ["chicken-tikka-pizza", "fajita-pizza"],
    "pasta": ["garlic-bread", "loaded-fries"],
    "burger": ["pepperoni-pizza", "chicken-wings"],
    "sandwich": ["garlic-bread", "caesar-salad"],
    "shawarma": ["chicken-tikka-pizza", "chicken-wings"],
    "karahi": ["chicken-tikka-pizza", "bbq-chicken-pizza"],
    "nihari": ["chicken-tikka-pizza", "fajita-pizza"],
    "fries": ["loaded-fries", "garlic-bread"],
    "momos": ["mozzarella-sticks", "chicken-wings"],
    "noodles": ["loaded-fries", "caesar-salad"],
    "rice": ["caesar-salad", "garlic-bread"],
    "juice": ["iced-tea", "fanta"],
    "tea": ["iced-tea", "coke"],
    "coffee": ["chocolate-milkshake", "iced-tea"],
}
ITEM_DETAIL_WORDS = [
    "ingredient", "ingredients", "what's in", "whats in", "contains",
    "made of", "made with", "tell me", "about", "describe", "details",
]

GENERIC_FALLBACK_PREFIX = "I can help you order!"

QUANTITY_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "a": 1, "an": 1, "ek": 1, "aik": 1, "teen": 3, "char": 4, "chaar": 4,
}

# Extra keywords beyond auto-generated ones from item names
EXTRA_ITEM_KEYWORDS: dict[str, list[str]] = {
    "bbq-chicken-pizza": ["bbq", "barbecue", "barbeque"],
    "chicken-tikka-pizza": ["tikka", "tandoori"],
    "pepperoni-pizza": ["pepperoni", "peproni", "peporoni", "peperoni"],
    "fajita-pizza": ["fajita"],
    "margherita-pizza": ["margherita", "margarita"],
    "veggie-supreme-pizza": ["veggie", "vegetable", "veggie supreme"],
    "hawaiian-pizza": ["hawaiian", "pineapple", "ham"],
    "garlic-bread": ["garlic bread", "garlic"],
    "chicken-wings": ["wings", "wing"],
    "loaded-fries": ["fries", "loaded fries"],
    "mozzarella-sticks": ["mozzarella", "mozzarella sticks", "cheese sticks"],
    "onion-rings": ["onion rings", "onion"],
    "caesar-salad": ["caesar", "salad"],
    "coke": ["coke", "coca cola", "coca-cola"],
    "sprite": ["sprite"],
    "mineral-water": ["water", "mineral water", "pani"],
    "fanta": ["fanta", "orange soda"],
    "iced-tea": ["iced tea", "ice tea", "peach tea"],
    "milkshake": ["milkshake", "shake", "chocolate shake"],
    "chocolate-lava-cake": ["lava cake", "lava", "molten"],
    "brownie": ["brownie", "browni"],
    "ice-cream-sundae": ["sundae", "ice cream", "icecream"],
    "cheesecake": ["cheesecake", "cheese cake"],
    "cookie-dough": ["cookie dough", "cookies"],
}


def _load_menu_items() -> list[dict]:
    with open(MENU_PATH, encoding="utf-8") as f:
        data = json.load(f)
    items: list[dict] = []
    for category in data["categories"]:
        items.extend(category["items"])
    return items


def _normalize(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s'-]", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text


def _contains_any(message: str, phrases: list[str]) -> bool:
    return any(phrase in message for phrase in phrases)


def _contains_word(message: str, word: str) -> bool:
    """Word-boundary match — prevents 'hi' matching inside 'something'."""
    return bool(re.search(rf"(?<!\w){re.escape(word)}(?!\w)", message))


def _build_item_keywords(menu_items: list[dict]) -> dict[str, list[str]]:
    keywords: dict[str, list[str]] = {}
    for item in menu_items:
        kws: list[str] = []
        name = item["name"].lower()
        kws.append(name)
        # Add individual significant words from name (skip short words)
        for word in name.split():
            if len(word) > 3 and word not in SKIP_ITEM_KEYWORDS:
                kws.append(word)
        kws.extend(EXTRA_ITEM_KEYWORDS.get(item["id"], []))
        keywords[item["id"]] = list(dict.fromkeys(kws))
    return keywords


def _match_items(message: str, menu_items: list[dict], item_keywords: dict[str, list[str]]) -> list[dict]:
    """Match items by keyword — longest keyword first for accuracy."""
    scored: list[tuple[int, dict]] = []
    for item in menu_items:
        for kw in sorted(item_keywords.get(item["id"], []), key=len, reverse=True):
            if kw in message:
                scored.append((len(kw), item))
                break
    # Deduplicate, keep highest score
    seen: set[str] = set()
    result: list[dict] = []
    for score, item in sorted(scored, key=lambda x: -x[0]):
        if item["id"] not in seen:
            seen.add(item["id"])
            result.append(item)
    return result


def _match_category(message: str) -> str | None:
    for category_id, aliases in CATEGORY_ALIASES.items():
        for alias in sorted(aliases, key=len, reverse=True):
            # Word-boundary match prevents "cake" matching inside "cheesecake"
            if re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", message):
                return category_id
    return None


def _is_menu_query(message: str) -> bool:
    return _contains_any(message, MENU_QUERY_WORDS)


def _format_price(price: float) -> str:
    return f"Rs {price:,.0f}"


def _names_with_prices(items: list[dict], limit: int = 8) -> str:
    shown = items[:limit]
    text = ", ".join(f"{i['name']} ({_format_price(i['price'])})" for i in shown)
    if len(items) > limit:
        text += f", and {len(items) - limit} more"
    return text


def _parse_quantity(message: str) -> int:
    digits = re.search(r"\b(\d+)\b", message)
    if digits:
        return max(1, min(10, int(digits.group(1))))
    for word, qty in QUANTITY_WORDS.items():
        if re.search(rf"\b{re.escape(word)}\b", message):
            return qty
    return 1


def _parse_size(message: str) -> str | None:
    for size, aliases in SIZE_ALIASES.items():
        if _contains_any(message, aliases):
            return size
    return None


def _closest_available_items(message: str, menu_items: list[dict]) -> tuple[str | None, list[dict]]:
    for unavailable, item_ids in UNAVAILABLE_ALTERNATIVES.items():
        if re.search(rf"(?<!\w){re.escape(unavailable)}(?!\w)", message):
            by_id = {item["id"]: item for item in menu_items}
            return unavailable, [by_id[item_id] for item_id in item_ids if item_id in by_id][:2]
    return None, []


def _unavailable_item_response(message: str, menu_items: list[dict]) -> dict | None:
    unavailable, alternatives = _closest_available_items(message, menu_items)
    if not unavailable:
        return None

    if alternatives:
        names = " or ".join(item["name"] for item in alternatives)
        reply = f"Sorry, {unavailable} is not available on our menu. You can try {names} instead."
    else:
        reply = (
            f"Sorry, {unavailable} is not available on our menu. "
            "Available categories are pizzas, sides, drinks, and desserts."
        )
    return {"reply": reply, "action": None}


def _cart_summary(cart: list[CartItem]) -> str:
    if not cart:
        return "Cart is empty."
    return ", ".join(
        f"{item.quantity}x {item.name}" + (f" ({item.size})" if item.size else "")
        for item in cart
    )


def _format_item_names(items: list[dict]) -> str:
    names = [item["name"].replace(" Pizza", "") for item in items]
    if len(names) <= 1:
        return names[0] if names else "that item"
    return ", ".join(names[:-1]) + f" aur {names[-1]}"


def _is_memory_query(message: str) -> bool:
    return _contains_any(message, MEMORY_QUERY_WORDS)


def _is_stop_command(message: str) -> bool:
    return _contains_any(message, STOP_WORDS + RUDE_STOP_WORDS)


def _is_rude_stop_command(message: str) -> bool:
    return _contains_any(message, RUDE_STOP_WORDS)


def _is_ambiguous_pending_request(
    msg: str,
    matched_items: list[dict],
    is_add: bool,
    is_remove: bool,
    is_show: bool,
    is_menu_q: bool,
) -> bool:
    if len(matched_items) < 2:
        return False
    if is_add or is_remove or is_show or is_menu_q:
        return False
    return any(item["category"] == "pizzas" for item in matched_items)


def _pending_action_from_size(
    size: str,
    session: dict,
    menu_items: list[dict],
) -> dict | None:
    pending = session.get("pending_items", [])
    if not pending:
        return None

    by_id = {item["id"]: item for item in menu_items}
    action_items = []
    for pending_item in pending:
        item = by_id.get(pending_item["id"])
        if not item:
            continue
        action_items.append(
            {
                "item": item,
                "quantity": int(pending_item.get("quantity", 1)),
                "size": size,
            }
        )
    if not action_items:
        return None

    names = _format_item_names([i["item"] for i in action_items])
    clear_pending(session)
    return {
        "reply": f"Done, {names} {size} size mein cart mein add kar diya.",
        "action": {"type": "add_multiple_to_cart", "items": action_items},
    }


def _show_category_response(category: str, menu_items: list[dict]) -> dict:
    label = CATEGORY_LABELS[category]
    in_cat = [i for i in menu_items if i["category"] == category]
    names = _names_with_prices(in_cat)
    return {
        "reply": f"We have {len(in_cat)} {label.lower()}: {names}. Just say the name to add one!",
        "action": {"type": "show_category", "category": category},
    }


def _match_by_tag(message: str, menu_items: list[dict]) -> list[dict]:
    matched = []
    for item in menu_items:
        for tag in item.get("tags", []):
            if re.search(rf"\b{re.escape(tag)}\b", message):
                matched.append(item)
                break
    return matched


GENERIC_WORDS = {"pizza", "pizzas", "drink", "drinks", "side", "sides", "dessert", "desserts", "food", "item", "order"}


def _fuzzy_suggest(message: str, menu_items: list[dict], item_keywords: dict[str, list[str]]) -> list[dict]:
    """Find items by partial name match or typo similarity."""
    words = [w for w in message.split() if len(w) > 3 and w not in GENERIC_WORDS]
    scored: list[tuple[int, dict]] = []

    for item in menu_items:
        name_lower = item["name"].lower()
        # Direct word overlap
        score = sum(2 for w in words if w in name_lower)
        # Keyword overlap (handles typos like peproni)
        for kw in item_keywords.get(item["id"], []):
            for w in words:
                if len(w) >= 4 and (w in kw or kw in w):
                    score += 3
                # One-char typo tolerance for words 5+ chars
                if len(w) >= 5 and len(kw) >= 5:
                    diff = sum(a != b for a, b in zip(w, kw)) + abs(len(w) - len(kw))
                    if diff <= 2:
                        score += 2
        if score > 0:
            scored.append((score, item))

    scored.sort(key=lambda x: -x[0])
    seen: set[str] = set()
    result: list[dict] = []
    for _, item in scored:
        if item["id"] not in seen:
            seen.add(item["id"])
            result.append(item)
    return result[:3]


def process_command(message: str, cart: list[CartItem], session_id: str | None = None) -> dict:
    session = get_session(session_id)
    remember_message(session, "user", message)

    msg = _normalize(message)
    menu_items = _load_menu_items()
    item_keywords = _build_item_keywords(menu_items)
    matched_items = _match_items(msg, menu_items, item_keywords)
    matched_category = _match_category(msg)
    is_add = _contains_any(msg, ADD_WORDS)
    is_remove = _contains_any(msg, REMOVE_WORDS)
    is_show = _contains_any(msg, SHOW_WORDS)
    is_menu_q = _is_menu_query(msg)
    requested_size = _parse_size(msg)

    if _is_stop_command(msg):
        reply = "Sorry, I'll stay quiet." if _is_rude_stop_command(msg) else ""
        if reply:
            remember_message(session, "ai", reply)
        return {
            "reply": reply,
            "action": {"type": "stop_speaking"},
            "source": "rules",
            "memory": snapshot(session),
        }

    unavailable = _unavailable_item_response(msg, menu_items)
    if unavailable:
        remember_message(session, "ai", unavailable["reply"])
        return {**unavailable, "source": "rules", "memory": snapshot(session)}

    if _is_memory_query(msg):
        reply = describe_memory(session, _cart_summary(cart))
        remember_message(session, "ai", reply)
        return {"reply": reply, "action": None, "source": "rules", "memory": snapshot(session)}

    if requested_size and session.get("pending_items"):
        result = _pending_action_from_size(requested_size, session, menu_items)
        if result:
            remember_message(session, "ai", result["reply"])
            return {**result, "source": "rules", "memory": snapshot(session)}

    if _is_ambiguous_pending_request(msg, matched_items, is_add, is_remove, is_show, is_menu_q):
        pizzas = [item for item in matched_items if item["category"] == "pizzas"]
        set_pending_items(session, pizzas, ["size"])
        names = _format_item_names(pizzas)
        reply = f"{names} kis size mein chahiye, medium ya large?"
        remember_message(session, "ai", reply)
        return {"reply": reply, "action": None, "source": "rules", "memory": snapshot(session)}

    if is_remove and cart and _contains_any(msg, ["that one", "last one", "isko", "usko", "woh"]):
        last = cart[-1]
        reply = f"{last.name} has been removed from your cart."
        remember_message(session, "ai", reply)
        return {
            "reply": reply,
            "action": {"type": "remove_from_cart", "item_id": last.id},
            "source": "rules",
            "memory": snapshot(session),
        }

    rule_result = _process_command_rules(message, cart)
    if not _should_try_llm(rule_result):
        remember_message(session, "ai", rule_result["reply"])
        return {**rule_result, "source": "rules", "memory": snapshot(session)}

    llm_result = _try_llm_with_timeout(message, cart, snapshot(session))
    if llm_result:
        remember_message(session, "ai", llm_result["reply"])
        return {**llm_result, "memory": snapshot(session)}

    remember_message(session, "ai", rule_result["reply"])
    return {**rule_result, "source": "rules", "memory": snapshot(session)}


def _should_try_llm(rule_result: dict) -> bool:
    if rule_result.get("action") is not None:
        return False

    reply = str(rule_result.get("reply", ""))
    return reply.startswith(GENERIC_FALLBACK_PREFIX)


def _llm_timeout_seconds() -> float:
    try:
        return max(1.0, min(15.0, float(os.getenv("LLM_TIMEOUT_SECONDS", "6"))))
    except ValueError:
        return 6.0


def _try_llm_with_timeout(message: str, cart: list[CartItem], memory: dict) -> dict | None:
    from services.llm_assistant import try_llm_command

    future = _llm_executor.submit(try_llm_command, message, cart, memory)
    try:
        return future.result(timeout=_llm_timeout_seconds())
    except TimeoutError:
        return None
    except Exception:
        return None


def _process_command_rules(message: str, cart: list[CartItem]) -> dict:
    msg = _normalize(message)
    menu_items = _load_menu_items()
    item_keywords = _build_item_keywords(menu_items)

    is_add = _contains_any(msg, ADD_WORDS)
    is_remove = _contains_any(msg, REMOVE_WORDS)
    is_show = _contains_any(msg, SHOW_WORDS)
    is_menu_q = _is_menu_query(msg)
    matched_items = _match_items(msg, menu_items, item_keywords)
    matched_category = _match_category(msg)

    unavailable = _unavailable_item_response(msg, menu_items)
    if unavailable:
        return unavailable

    # --- Help ---
    if _contains_any(msg, HELP_WORDS):
        return {
            "reply": (
                "I can help you browse our menu, add items, and checkout. "
                "Try: 'what desserts do you have?', 'add a pepperoni pizza', "
                "'which one is spicy?', or 'checkout'."
            ),
            "action": None,
        }

    # --- Greeting ---
    if any(_contains_word(msg, w) for w in GREETING_WORDS) and len(msg.split()) <= 4:
        return {
            "reply": (
                "Hello! Welcome to Prissol Pizza. We have pizzas, sides, drinks, and desserts. "
                "What would you like to try today?"
            ),
            "action": None,
        }

    # --- Checkout ---
    if _contains_any(msg, CHECKOUT_WORDS):
        if not cart:
            return {"reply": "Your cart is empty. Tell me what you'd like to order first!", "action": None}
        return {
            "reply": "Great! Starting checkout for you now...",
            "action": {"type": "checkout"},
        }

    # --- Cart query ---
    if _contains_any(msg, CART_WORDS):
        if not cart:
            return {"reply": "Your cart is empty. What would you like to order?", "action": None}
        total = sum(i.price * i.quantity for i in cart)
        items_str = ", ".join(f"{i.quantity}x {i.name}" for i in cart)
        return {"reply": f"Your cart: {items_str}. Total is {_format_price(total)}.", "action": None}

    # --- Item detail query ("ingredients in chicken tikka pizza") — before tag matching ---
    if (
        matched_items
        and not is_add
        and not is_remove
        and (
            _contains_any(msg, ITEM_DETAIL_WORDS)
            or is_menu_q
            or "what is" in msg
            or "what are" in msg
        )
    ):
        item = matched_items[0]
        return {
            "reply": (
                f"{item['name']} ({_format_price(item['price'])}): "
                f"{item['description']}. Want me to add it to your cart?"
            ),
            "action": {"type": "show_category", "category": item["category"]},
        }

    # --- Tag / attribute query ("which one is spicy?", "vegetarian options") ---
    tagged = _match_by_tag(msg, menu_items)
    if tagged and not matched_items and not is_add and not is_remove:
        if matched_category:
            tagged = [i for i in tagged if i["category"] == matched_category] or tagged
        names = ", ".join(i["name"] for i in tagged[:4])
        return {
            "reply": f"Great question! I'd suggest: {names}. Just say the name to add one!",
            "action": {"type": "show_category", "category": tagged[0]["category"]},
        }

    # --- Full / general menu query ---
    if _contains_any(msg, ["full menu", "entire menu", "everything", "all items", "complete menu"]) or (
        is_menu_q and not matched_category and not matched_items
    ):
        summary = ", ".join(
            f"{len([i for i in menu_items if i['category'] == c])} {CATEGORY_LABELS[c]}"
            for c in CATEGORY_LABELS
        )
        return {
            "reply": f"Our menu has {summary}. Which category would you like to explore?",
            "action": {"type": "show_category", "category": "pizzas"},
        }

    # --- Price query (before category listing when item is known) ---
    if _contains_any(msg, PRICE_WORDS):
        if matched_items:
            item = matched_items[0]
            return {
                "reply": f"{item['name']} is {_format_price(item['price'])}. Shall I add it to your cart?",
                "action": {"type": "show_category", "category": item["category"]},
            }
        if matched_category:
            in_cat = [i for i in menu_items if i["category"] == matched_category]
            return {
                "reply": f"Here are the prices: {_names_with_prices(in_cat)}.",
                "action": {"type": "show_category", "category": matched_category},
            }
        cheapest = min(menu_items, key=lambda i: i["price"])
        priciest = max(menu_items, key=lambda i: i["price"])
        return {
            "reply": (
                f"Prices range from {_format_price(cheapest['price'])} ({cheapest['name']}) "
                f"to {_format_price(priciest['price'])} ({priciest['name']}). "
                "Which item would you like to know about?"
            ),
            "action": None,
        }

    # --- Fuzzy item match before broad category listing ---
    if not matched_items and matched_category and not is_menu_q:
        fuzzy = _fuzzy_suggest(msg, menu_items, item_keywords)
        fuzzy = [i for i in fuzzy if i["category"] == matched_category]
        if len(fuzzy) == 1:
            target = fuzzy[0]
            return {
                "reply": f"{target['name']} added to your cart. Anything else?",
                "action": {
                    "type": "add_to_cart",
                    "item": target,
                    "quantity": _parse_quantity(msg),
                },
            }

    # --- Category menu query ("what do you have in desert/dessert") ---
    if matched_category and not matched_items and (is_menu_q or is_show or not is_add):
        return _show_category_response(matched_category, menu_items)

    # --- Recommendation ---
    if _contains_any(msg, RECOMMEND_WORDS):
        pool = menu_items
        if matched_category:
            pool = [i for i in pool if i["category"] == matched_category]
        top = sorted(pool, key=lambda i: i.get("sales_count", 0), reverse=True)[:3]
        names = ", ".join(i["name"] for i in top)
        category = matched_category or top[0]["category"]
        return {
            "reply": f"Our most popular picks: {names}. Say the name and I'll add it!",
            "action": {"type": "show_category", "category": category},
        }

    # --- Remove ---
    if is_remove:
        cart_ids = {i.id for i in cart}
        removable = [i for i in matched_items if i["id"] in cart_ids]
        if removable:
            target = removable[0]
            return {
                "reply": f"{target['name']} has been removed from your cart.",
                "action": {"type": "remove_from_cart", "item_id": target["id"]},
            }
        if matched_items:
            return {"reply": f"{matched_items[0]['name']} is not in your cart.", "action": None}
        return {"reply": "Which item would you like me to remove?", "action": None}

    # --- Add ---
    if is_add and matched_items:
        target = matched_items[0]
        qty = _parse_quantity(msg)
        qty_str = f"{qty}x " if qty > 1 else ""
        return {
            "reply": f"{qty_str}{target['name']} added to your cart. Anything else?",
            "action": {"type": "add_to_cart", "item": target, "quantity": qty},
        }

    if is_add and matched_category:
        in_cat = [i for i in menu_items if i["category"] == matched_category]
        return {
            "reply": f"Which one? We have: {_names_with_prices(in_cat)}.",
            "action": {"type": "show_category", "category": matched_category},
        }

    # --- Show category (explicit) ---
    if matched_category and is_show:
        return _show_category_response(matched_category, menu_items)

    # --- Item mentioned without verb → add ---
    if matched_items and not is_remove:
        target = matched_items[0]
        qty = _parse_quantity(msg)
        return {
            "reply": f"{target['name']} added to your cart. Anything else?",
            "action": {"type": "add_to_cart", "item": target, "quantity": qty},
        }

    # --- Smart fallback: fuzzy match instead of generic error ---
    suggestions = _fuzzy_suggest(msg, menu_items, item_keywords)
    if suggestions:
        names = ", ".join(i["name"] for i in suggestions)
        return {
            "reply": f"Did you mean: {names}? Just say the name and I'll add it!",
            "action": {"type": "show_category", "category": suggestions[0]["category"]},
        }

    # --- Final helpful fallback (never a dead end) ---
    return {
        "reply": (
            "I can help you order! We have Pizzas, Sides, Drinks, and Desserts. "
            "Try asking: 'what desserts do you have?', 'show me pizzas', "
            "'add a coke', or 'what do you recommend?'"
        ),
        "action": None,
    }
