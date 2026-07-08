"""Smart kiosk AI assistant — handles natural language, typos, and full menu knowledge."""

from __future__ import annotations

import json
import os
import re
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from pathlib import Path

from models.schemas import CartItem
from services.language import (
    coerce_reply_language,
    expand_message_for_matching,
    generic_help_reply,
    resolve_language,
    say,
)
from services.voice_text import strip_markdown_for_voice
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
        "sweet", "sweets", "meetha", "meethay", "mithai", "pudding", "cake", "cakes",
    ],
}

MENU_QUERY_WORDS = [
    "what do you have", "what have you got", "what's available", "what is available",
    "do you have", "do you sell", "do you serve", "can i get", "can i have",
    "what are", "what is in", "what kind of", "what types of", "what options",
    "tell me about", "show me", "list", "options", "available", "menu",
    "what's on", "what is on", "anything in", "got any", "have any",
    "in dessert", "in desert", "in pizza", "in drink", "in side",
    "kya hai", "kya milta hai", "kya available hai", "menu dikhao", "options batao",
]

ADD_WORDS = [
    "add", "get me", "give me", "i want", "i'll have", "i would like",
    "order", "put", "dal do", "daal do", "dalo", "daalo", "kardo", "kar do",
    "krdo", "kr do", "le lo", "lelo", "chahiye", "mangwao",
    "mujhe", "mujhay", "dena", "de do", "de dena", "laga do", "lagao", "order kar do",
    "add kar do",
]
REMOVE_WORDS = [
    "remove", "delete", "take off", "cancel", "hata", "hatao", "hata do",
    "nikal", "nikalo", "nikal do", "hata dena", "cancel kar do",
]
QUANTITY_DECREASE_WORDS = [
    "kam kar do", "kam karo", "kam kr do", "kam krdo", "km kar do", "km karo",
    "km kr do", "km krdo", "ek kam", "aik kam", "one less", "reduce quantity",
    "decrease quantity", "ghata do", "ghatao", "ghata kar do", "ghata kr do",
    "minus one", "quantity kam", "qty kam", "thori kam", "kam kar den",
    "kam kar dein", "ek ghata", "aik ghata", "less quantity",
    "quantity decrease", "quantity reduce", "کم کر", "کتنی کم",
]
QUANTITY_INCREASE_WORDS = [
    "aur add", "ek aur", "aik aur", "one more", "add one more", "zyada kar do",
    "zyada karo", "badha do", "badhao", "badha kar do", "increase quantity",
    "plus one", "quantity zyada", "do aur", "2 aur", "quantity increase",
    "ایک اور", "دو اور", "مزید",
]
SHOW_WORDS = [
    "show", "display", "open", "dikhao", "dikha", "dekhao", "kholo", "batao",
    "menu dikhao", "dikha do",
]
CHECKOUT_WORDS = [
    # English
    "checkout", "check out", "chekout", "chek out", "check-out",
    "pay", "bill", "payment", "confirm order", "place order",
    "order done", "done with order", "finish order", "complete order", "finalize order",
    "proceed to checkout", "that's all", "thats all", "that is all",
    "nothing else", "no more", "i am done", "i'm done", "im done", "all done",
    # Roman Urdu
    "bill kar do", "bill bana do", "bill bana dein", "bill kar dein",
    "order confirm", "order complete", "order khatam", "order ho gaya", "order hogaya",
    "order complete kar do", "order done karo", "done karo", "order finalize karo",
    "bas ho gaya", "bas hogaya", "bas itna hi", "bas yahi hai",
    "checkout karo", "checkout kar do", "checkout kr do", "checkout krdo",
    "payment karo", "pay kar do", "aur nahi", "khatam kar do", "order khatam kar do",
    "order mukammal", "mukammal kar do", "order pura ho gaya",
    # Urdu script (via transliteration in expand_message_for_matching)
    "order mukammal", "mukammal ho gaya", "adaiigi", "adaigi",
]

# Raw Urdu script — matched on original message before normalize
CHECKOUT_URDU_SCRIPT_MARKERS = (
    "آرڈر مکمل",
    "آرڈر ہو گیا",
    "آرڈر ہوگیا",
    "آرڈر ختم",
    "آرڈر مکمل کر",
    "چیک آؤٹ",
    "چیکاوٹ",
    "بل بنا",
    "بل کر",
    "ادائیگی",
    "بس ہو گیا",
    "بس ہوگیا",
    "مکمل کر",
    "آرڈر done",
    "آرڈر ڈن",
)
CART_WORDS = [
    "my cart", "what's in my cart", "cart total", "how much is my order",
    "cart dikhao", "cart mein kya", "total kitna", "kitne paise", "kitna bill",
    "mera cart", "mera order", "order dikhao", "bill kitna", "total batao", "kitne rupey",
]
GREETING_WORDS = [
    "hello", "hi", "hey", "good morning", "good evening", "salam", "assalam",
    "assalamu alaikum", "assalam o alaikum", "adaab", "kaise ho",
]
PRICE_WORDS = [
    "how much", "price", "cost", "how expensive", "kitne ka", "kitnay ka",
    "kitne ka hai", "qeemat", "rate kya hai", "daam",
]
SIZE_ALIASES = {
    "small": ["small", "chota", "choti", "chota wala", "chhota", "چھوٹا", "smol"],
    "medium": ["medium", "regular", "normal", "medium wala", "darmiyana", "درمیانہ"],
    "large": ["large", "big", "bara", "bari", "large wala", "بڑا", "bada"],
}
VALID_PIZZA_SIZES = ("small", "medium", "large")
CHICKEN_MEAT_WORDS = [
    "chicken", "chiken", "murgh", "murgha", "tikka", "fajita", "bbq chicken",
    "چکن", "مرغ", "مرغی", "ٹکہ",
]
BEEF_MEAT_WORDS = [
    "beef", "gosht", "pepperoni", "beef wala", "beef wali",
    "بیف", "گوشت", "پیپرونی",
]
MENU_READ_WORDS = [
    "menu btao", "menu batao", "menu bol do", "menu sunao", "menu suna do",
    "menu bata dein", "menu bata den", "menu bata do", "pura menu", "poora menu",
    "full menu", "read menu", "speak menu", "say the menu", "tell me the menu",
    "menu list", "bol do menu", "menu bol", "ha menu", "han menu", "haan menu",
    "ji menu", "yes menu", "menu padho", "mujhe menu", "menu suna dein",
    "مینو بتائیں", "مینو بول", "مینو سنا", "مینو بتا", "مینو سنائیں",
]
WAIT_WORDS = [
    "intezar", "intizar", "wait", "ruko", "ruk", "rukiye", "dekh raha", "dekh rahi",
    "menu dekh", "soch raha", "soch rahi", "time do", "thori dair", "ek minute",
    "hold on", "bas dekho", "abhi dekh", "wait karo", "thoda waqt", "rukh jao",
    "انتظار", "دیکھ رہ", "رک", "سوچ رہ", "ذرا",
]
CHICKEN_PIZZA_IDS = ("chicken-tikka-pizza", "fajita-pizza", "bbq-chicken-pizza")
BEEF_PIZZA_IDS = ("pepperoni-pizza",)
RECOMMEND_WORDS = [
    "recommend", "suggest", "suggestion", "best", "popular", "famous", "top",
    "bestseller", "best seller", "favorite", "favourite", "pick for me",
    "recommend karo", "suggest karo", "mashhoor", "best sellers",
]
HELP_WORDS = ["help", "what can you do", "how does this work", "how to order", "commands"]
MEMORY_QUERY_WORDS = [
    "maine kya bola", "main ne kya bola", "meine kya bola", "what did i say",
    "mera order kya", "meri order kya", "what is my order", "kya order hai",
]
STOP_WORDS = [
    "stop", "stop speaking", "stop it", "be quiet", "quiet", "pause",
    "shut up", "shutup", "shut-up",
    "bas", "bas karo", "band karo", "ruk jao", "ruk ja", "ruko", "ruk",
    "chup", "chup karo", "chup ho jao", "chup raho", "chup kar", "khamosh",
]
RUDE_STOP_WORDS = ["shut up", "shutup", "chup", "chup karo"]
STOP_URDU_MARKERS = ("چپ", "رک", "بس", "خاموش")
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


def _finalize(session: dict, result: dict) -> dict:
    reply = str(result.get("reply", ""))
    if reply:
        # Clean markdown markers so UI/TTS never shows or says symbols like ** or _
        cleaned = strip_markdown_for_voice(reply)
        result = {**result, "reply": coerce_reply_language(session, cleaned)}
    return result

QUANTITY_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
    "a": 1, "an": 1, "ek": 1, "aik": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4,
}
FOLLOW_UP_WORDS = ["kar do", "kr do", "kardo", "krdo", "dal do", "daal do", "dalo", "daalo"]

# Extra keywords beyond auto-generated ones from item names
EXTRA_ITEM_KEYWORDS: dict[str, list[str]] = {
    "bbq-chicken-pizza": ["bbq", "barbecue", "barbeque"],
    "chicken-tikka-pizza": ["tikka", "tandoori", "chicken tikka"],
    "pepperoni-pizza": ["pepperoni", "peproni", "peporoni", "peperoni", "piparoni"],
    "fajita-pizza": ["fajita"],
    "margherita-pizza": ["margherita", "margarita"],
    "veggie-supreme-pizza": ["veggie", "vegetable", "veggie supreme"],
    "hawaiian-pizza": ["hawaiian", "pineapple", "ham"],
    "garlic-bread": ["garlic bread", "garlic", "lasan ki roti"],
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


def _is_quantity_decrease(msg: str) -> bool:
    if _contains_any(msg, QUANTITY_DECREASE_WORDS):
        return True
    if re.search(r"\b(ek|aik|one|1)\s+(kam|km|ghata|less)\b", msg):
        return True
    if re.search(r"\b(\d+)\s*(kam|km|ghata|less)\b", msg):
        return True
    if re.search(r"\b(kam|km|ghata|reduce|decrease|minus)\b", msg) and not _contains_any(
        msg, REMOVE_WORDS
    ):
        return True
    return False


def _is_quantity_increase(msg: str) -> bool:
    if _contains_any(msg, QUANTITY_INCREASE_WORDS):
        return True
    if re.search(r"\b(ek|aik|one|1)\s+(aur|more|zyada)\b", msg):
        return True
    if re.search(r"\b(\d+)\s*(aur|more|zyada)\b", msg):
        return True
    return False


def _parse_quantity_change(msg: str) -> tuple[str, int] | None:
    """Return ('delta', n) or ('set', n) for cart quantity changes."""
    if _is_quantity_decrease(msg):
        m = re.search(r"\b(\d+)\s*(kam|km|ghata|less)\b", msg)
        if m:
            return ("delta", -max(1, min(10, int(m.group(1)))))
        if re.search(r"\b(ek|aik|one|1)\s+(kam|km|ghata|less)\b", msg):
            return ("delta", -1)
        return ("delta", -1)

    if _is_quantity_increase(msg):
        m = re.search(r"\b(\d+)\s*(aur|more|zyada)\b", msg)
        if m:
            return ("delta", max(1, min(10, int(m.group(1)))))
        if re.search(r"\b(ek|aik|one|1)\s+(aur|more|zyada)\b", msg):
            return ("delta", 1)
        return ("delta", 1)

    m = re.search(r"\b(?:quantity|qty)\s*(?:ko\s*)?(\d+)\b", msg)
    if m and not _contains_any(msg, ADD_WORDS):
        return ("set", max(1, min(10, int(m.group(1)))))

    return None


def _cart_menu_items(cart: list[CartItem], menu_items: list[dict]) -> list[dict]:
    cart_ids = {i.id for i in cart}
    return [item for item in menu_items if item["id"] in cart_ids]


def _quantity_adjust_response(
    msg: str,
    cart: list[CartItem],
    session: dict,
    menu_items: list[dict],
    item_keywords: dict[str, list[str]],
) -> dict | None:
    change = _parse_quantity_change(msg)
    if not change or not cart:
        return None

    kind, value = change
    in_cart_menu = _cart_menu_items(cart, menu_items)
    matched = _match_items(msg, in_cart_menu, item_keywords)

    if not matched:
        if len(cart) == 1:
            by_id = {item["id"]: item for item in menu_items}
            only = by_id.get(cart[0].id)
            matched = [only] if only else []
        else:
            return {
                "reply": say(
                    session,
                    "Which item should I change the quantity for?",
                    "Kis item ki quantity change karun?",
                    "کس آئٹم کی quantity تبدیل کروں؟",
                ),
                "action": None,
            }

    if not matched:
        return None

    target = matched[0]
    cart_item = next((i for i in cart if i.id == target["id"]), None)
    if not cart_item:
        return {
            "reply": say(
                session,
                f"{target['name']} is not in your cart.",
                f"{target['name']} aap ke cart mein nahi hai.",
                f"{target['name']} آپ کے کارٹ میں نہیں ہے۔",
            ),
            "action": None,
        }

    if kind == "delta":
        new_qty = cart_item.quantity + value
    else:
        new_qty = value

    new_qty = max(1, min(10, new_qty))

    if new_qty == cart_item.quantity:
        return {
            "reply": say(
                session,
                f"{target['name']} is already at quantity {cart_item.quantity}. Minimum is 1.",
                f"{target['name']} ki quantity pehle se {cart_item.quantity} hai. Kam se kam 1 rehni chahiye.",
                f"{target['name']} کی quantity پہلے سے {cart_item.quantity} ہے۔ کم از کم 1 رہنی چاہیے۔",
            ),
            "action": None,
        }

    return {
        "reply": say(
            session,
            f"Updated {target['name']} to {new_qty} in your cart.",
            f"Theek hai, {target['name']} ki quantity {new_qty} kar di.",
            f"ٹھیک ہے، {target['name']} کی quantity {new_qty} کر دی۔",
        ),
        "action": {
            "type": "set_cart_quantity",
            "item_id": target["id"],
            "quantity": new_qty,
        },
    }


def _is_full_remove(msg: str) -> bool:
    """Full line-item remove — not quantity decrease."""
    if not _contains_any(msg, REMOVE_WORDS):
        return False
    if _is_quantity_decrease(msg):
        return False
    if re.search(r"\b(poora|puri|sara|all|complete)\s+(hata|nikal|remove)\b", msg):
        return True
    return True


def _parse_size(message: str) -> str | None:
    for size, aliases in SIZE_ALIASES.items():
        if _contains_any(message, aliases):
            return size
    return None


def _size_options_label(session: dict) -> str:
    return say(
        session,
        "small, medium, or large",
        "small, medium ya large",
        "small، medium یا large",
    )


def _ask_pizza_size(session: dict, item_name: str) -> str:
    opts = _size_options_label(session)
    return say(
        session,
        f"{item_name} — which size? {opts}?",
        f"{item_name} kis size mein chahiye? {opts}?",
        f"{item_name} کس سائز میں چاہیے؟ {opts}؟",
    )


def _parse_meat_choice(message: str) -> str | None:
    if _contains_any(message, CHICKEN_MEAT_WORDS):
        return "chicken"
    if _contains_any(message, BEEF_MEAT_WORDS):
        return "beef"
    return None


def _is_pizza(item: dict) -> bool:
    return item.get("category") == "pizzas"


def _pizza_meat_is_clear(item: dict) -> bool:
    name = item.get("name", "").lower()
    tags = set(item.get("tags") or [])
    if tags & {"chicken", "ham", "vegetarian"}:
        return True
    if any(k in name for k in ("chicken", "pepperoni", "margherita", "veggie", "hawaiian")):
        return True
    return False


def _welcome_reply(session: dict) -> str:
    return say(
        session,
        (
            "Hello! Welcome to Domino's Pizza. The menu is on your screen — "
            "tell me what you'd like to add. If you want, I can read the menu aloud. "
            "I'm waiting for you."
        ),
        (
            "Assalam o alaikum! Do mee noz pizza mein khush amdeed. "
            "Yeh مینو screen par hai — jo add karna ho bata dein. "
            "Agar chahen to poora مینو bhi bata sakta hun. "
            "Main aap ke jawab ka intezar kar raha hun."
        ),
        (
            "السلام علیکم! ڈومی نوز پیزا میں خوش آمدید۔ "
            "یہ مینو اسکرین پر ہے — جو شامل کرنا ہو بتائیں۔ "
            "اگر چاہیں تو مکمل مینو بھی بتا دیتا ہوں۔ "
            "میں آپ کے جواب کا انتظار کر رہا ہوں۔"
        ),
    )


def _is_menu_read_request(message: str, msg: str) -> bool:
    return _contains_any(message, MENU_READ_WORDS) or _contains_any(msg, MENU_READ_WORDS)


def _is_wait_request(msg: str) -> bool:
    return _contains_any(msg, WAIT_WORDS)


def _wait_ack_response(session: dict) -> dict:
    return {
        "reply": say(
            session,
            "Sure, take your time. I'll wait — just tell me when you're ready.",
            "Theek hai, araam se dekhein. Main intezar kar raha hun — jab tayar hon tab bolen.",
            "ٹھیک ہے، آرام سے دیکھیں۔ میں انتظار کر رہا ہوں — جب تیار ہوں tab بولیں۔",
        ),
        "action": None,
    }


def _voice_menu_response(menu_items: list[dict], session: dict) -> dict:
    chunks: list[str] = []
    for cat_id, label in CATEGORY_LABELS.items():
        in_cat = [i for i in menu_items if i["category"] == cat_id]
        if not in_cat:
            continue
        items_text = ", ".join(f"{i['name']} {_format_price(i['price'])}" for i in in_cat)
        chunks.append(f"{label}: {items_text}")
    menu_line = ". ".join(chunks)
    return {
        "reply": say(
            session,
            f"Here's our menu. {menu_line}. Tell me what to add.",
            f"Yeh hamara مینو hai. {menu_line}. Jo add karna ho bata dein.",
            f"یہ ہمارا مینو ہے۔ {menu_line}۔ جو add کرنا ہو بتائیں۔",
        ),
        "action": {"type": "show_category", "category": "pizzas"},
    }


def _pizza_follow_up_question(session: dict, item: dict, missing: list[str]) -> dict:
    name = item.get("name", "pizza")
    opts = _size_options_label(session)
    if "meat" in missing and "size" in missing:
        reply = say(
            session,
            f"For {name}: chicken or beef? And which size — {opts}?",
            f"{name} ke liye: chicken ya beef? Aur size — {opts}?",
            f"{name} کے لیے: chicken یا beef؟ اور سائز — {opts}؟",
        )
    elif "size" in missing:
        reply = _ask_pizza_size(session, name)
    elif "meat" in missing:
        reply = say(
            session,
            "Would you like chicken or beef?",
            "Chicken chahiye ya beef?",
            "Chicken چاہیے یا beef؟",
        )
    elif "item" in missing:
        reply = say(
            session,
            f"Which pizza? Chicken Tikka, Fajita, BBQ Chicken, or Pepperoni? Then pick size: {opts}.",
            f"Kaun sa pizza? Chicken Tikka, Fajita, BBQ Chicken, ya Pepperoni? Phir size: {opts}.",
            f"کون سا pizza؟ Chicken Tikka، Fajita، BBQ Chicken، یا Pepperoni؟ پھر سائز: {opts}.",
        )
    else:
        reply = _ask_pizza_size(session, name)
    return {"reply": reply, "action": None}


def _finish_pending_add(session: dict, menu_items: list[dict]) -> dict | None:
    pending_list = session.get("pending_items") or []
    if not pending_list:
        return None

    by_id = {item["id"]: item for item in menu_items}
    action_items = []
    names: list[str] = []

    for pending_item in pending_list:
        item = by_id.get(pending_item.get("id", ""))
        if not item:
            return None
        qty = max(1, int(pending_item.get("quantity", 1)))
        size = pending_item.get("size")
        if not size or size not in VALID_PIZZA_SIZES:
            return None
        action_items.append({"item": item, "quantity": qty, "size": size})
        names.append(item["name"])

    clear_pending(session)
    label = _format_item_names([{"name": n} for n in names])
    size = action_items[0].get("size", "medium")
    return {
        "reply": say(
            session,
            f"Done! {label} ({size}) added to your cart.",
            f"Theek hai! {label} ({size}) cart mein add ho gaya.",
            f"ٹھیک ہے! {label} ({size}) کارٹ میں شامل ہو گیا۔",
        ),
        "action": {"type": "add_multiple_to_cart", "items": action_items},
    }


def _resolve_pizza_item_from_meat(
    meat: str,
    msg: str,
    menu_items: list[dict],
    item_keywords: dict[str, list[str]],
) -> dict | None:
    pool_ids = CHICKEN_PIZZA_IDS if meat == "chicken" else BEEF_PIZZA_IDS
    pool = [i for i in menu_items if i["id"] in pool_ids]
    matched = _match_items(msg, pool, item_keywords)
    if matched:
        return matched[0]
    if meat == "beef" and len(BEEF_PIZZA_IDS) == 1:
        return next((i for i in menu_items if i["id"] == BEEF_PIZZA_IDS[0]), None)
    return None


def _resolve_pending_clarifications(
    msg: str,
    message: str,
    session: dict,
    menu_items: list[dict],
) -> dict | None:
    pending_list = session.get("pending_items") or []
    missing = list(session.get("missing_details") or [])
    if not pending_list or not missing:
        return None

    item_keywords = _build_item_keywords(menu_items)
    pending = pending_list[0]
    size = _parse_size(msg)
    meat = _parse_meat_choice(msg)

    if "meat" in missing and meat:
        pending["meat_preference"] = meat
        missing.remove("meat")
        if "item" in missing or not pending.get("id"):
            resolved = _resolve_pizza_item_from_meat(meat, msg, menu_items, item_keywords)
            if resolved:
                pending["id"] = resolved["id"]
                pending["name"] = resolved["name"]
                if "item" in missing:
                    missing.remove("item")
            elif "item" not in missing:
                missing.append("item")

    if "size" in missing and size:
        pending["size"] = size
        missing.remove("size")

    matched = _match_items(msg, menu_items, item_keywords)
    if "item" in missing and matched and _is_pizza(matched[0]):
        pending["id"] = matched[0]["id"]
        pending["name"] = matched[0]["name"]
        missing.remove("item")

    session["pending_items"] = pending_list
    session["missing_details"] = missing

    if missing:
        item = next(
            (i for i in menu_items if i["id"] == pending.get("id")),
            {"name": pending.get("name", "pizza")},
        )
        return _pizza_follow_up_question(session, item, missing)

    if not pending.get("id"):
        return _pizza_follow_up_question(session, {"name": "pizza"}, ["item"])

    return _finish_pending_add(session, menu_items)


def _pizza_add_or_defer(
    target: dict,
    qty: int,
    msg: str,
    session: dict,
) -> dict:
    size = _parse_size(msg)
    meat = _parse_meat_choice(msg)
    missing: list[str] = []

    if not size:
        missing.append("size")
    if not _pizza_meat_is_clear(target) and not meat:
        missing.append("meat")

    if not missing:
        if not size or size not in VALID_PIZZA_SIZES:
            missing.append("size")
            set_pending_items(
                session,
                [{
                    "id": target["id"],
                    "name": target["name"],
                    "category": target["category"],
                    "quantity": qty,
                    "size": None,
                    "meat_preference": meat,
                }],
                missing,
            )
            return _pizza_follow_up_question(session, target, missing)

        qty_str = f"{qty}x " if qty > 1 else ""
        size_label = size
        return {
            "reply": say(
                session,
                f"{qty_str}{target['name']} ({size_label}) added to your cart.",
                f"Ji, {qty_str}{target['name']} ({size_label}) cart mein add ho gaya.",
                f"جی، {qty_str}{target['name']} ({size_label}) کارٹ میں شامل ہو گیا۔",
            ),
            "action": {
                "type": "add_to_cart",
                "item": target,
                "quantity": qty,
                "size": size_label,
            },
        }

    set_pending_items(
        session,
        [{
            "id": target["id"],
            "name": target["name"],
            "category": target["category"],
            "quantity": qty,
            "size": size,
            "meat_preference": meat,
        }],
        missing,
    )
    return _pizza_follow_up_question(session, target, missing)


def _generic_pizza_order_response(
    msg: str,
    session: dict,
    menu_items: list[dict],
) -> dict | None:
    if not re.search(r"\bpizza\b", msg):
        return None
    meat = _parse_meat_choice(msg)
    size = _parse_size(msg)
    missing: list[str] = []
    if not meat:
        missing.append("meat")
    if not size:
        missing.append("size")
    missing.append("item")

    set_pending_items(
        session,
        [{"id": "", "name": "pizza", "category": "pizzas", "quantity": _parse_quantity(msg) or 1}],
        missing,
    )

    if meat:
        item_keywords = _build_item_keywords(menu_items)
        resolved = _resolve_pizza_item_from_meat(meat, msg, menu_items, item_keywords)
        if resolved:
            session["pending_items"][0]["id"] = resolved["id"]
            session["pending_items"][0]["name"] = resolved["name"]
            session["missing_details"] = [m for m in missing if m != "item"]
            if not session["missing_details"]:
                finished = _finish_pending_add(session, menu_items)
                if finished:
                    return finished
            return _pizza_follow_up_question(session, resolved, session["missing_details"])

    return _pizza_follow_up_question(session, {"name": "pizza"}, missing)


def _maybe_add_item(
    target: dict,
    qty: int,
    msg: str,
    session: dict,
) -> dict:
    if _is_pizza(target):
        return _pizza_add_or_defer(target, qty, msg, session)
    qty_str = f"{qty}x " if qty > 1 else ""
    return {
        "reply": say(
            session,
            f"{qty_str}{target['name']} added to your cart.",
            f"Ji, {qty_str}{target['name']} cart mein add ho gaya.",
            f"جی، {qty_str}{target['name']} کارٹ میں شامل ہو گیا۔",
        ),
        "action": {"type": "add_to_cart", "item": target, "quantity": qty},
    }


def _closest_available_items(message: str, menu_items: list[dict]) -> tuple[str | None, list[dict]]:
    for unavailable, item_ids in UNAVAILABLE_ALTERNATIVES.items():
        if re.search(rf"(?<!\w){re.escape(unavailable)}(?!\w)", message):
            by_id = {item["id"]: item for item in menu_items}
            return unavailable, [by_id[item_id] for item_id in item_ids if item_id in by_id][:2]
    return None, []


def _unavailable_item_response(
    message: str,
    menu_items: list[dict],
    session: dict | None = None,
) -> dict | None:
    unavailable, alternatives = _closest_available_items(message, menu_items)
    if not unavailable:
        return None

    if alternatives:
        names = " or ".join(item["name"] for item in alternatives)
        reply = (
            say(
                session or {},
                f"Sorry, {unavailable} is not available on our menu. You can try {names} instead.",
                f"Maaf kijiye, {unavailable} hamare مینو par available nahi hai. Aap {names} try kar sakte hain.",
                f"معذرت، {unavailable} ہمارے مینو پر دستیاب نہیں ہے۔ آپ {names} آزما سکتے ہیں۔",
            )
            if session
            else f"Sorry, {unavailable} is not available on our menu. You can try {names} instead."
        )
    else:
        reply = (
            say(
                session or {},
                (
                    f"Sorry, {unavailable} is not available on our menu. "
                    "Available categories are pizzas, sides, drinks, and desserts."
                ),
                (
                    f"Maaf kijiye, {unavailable} hamare مینو par nahi hai. "
                    "Hamare paas pizzas, sides, drinks aur desserts hain."
                ),
                (
                    f"معذرت، {unavailable} ہمارے مینو پر نہیں ہے۔ "
                    "ہمارے پاس pizzas، sides، drinks اور desserts ہیں۔"
                ),
            )
            if session
            else (
                f"Sorry, {unavailable} is not available on our menu. "
                "Available categories are pizzas, sides, drinks, and desserts."
            )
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


def _is_checkout_request(message: str) -> bool:
    if any(marker in message for marker in CHECKOUT_URDU_SCRIPT_MARKERS):
        return True
    return _contains_any(message, CHECKOUT_WORDS)


def _message_requests_checkout(raw_message: str, normalized: str) -> bool:
    return _is_checkout_request(raw_message) or _is_checkout_request(normalized)


def _checkout_response(cart: list[CartItem], session: dict) -> dict:
    if not cart:
        return {
            "reply": say(
                session,
                "Your cart is empty. Add something first, then say order done or checkout.",
                "Cart khali hai. Pehle kuch add karein, phir order done ya checkout bolen.",
                "کارٹ خالی ہے۔ پہلے کچھ شامل کریں، پھر آرڈر مکمل یا چیک آؤٹ کہیں۔",
            ),
            "action": None,
        }
    return {
        "reply": say(
            session,
            "Done! Proceeding to checkout now.",
            "Theek hai! Order complete — ab checkout ho raha hai.",
            "ٹھیک ہے! آرڈر مکمل — اب چیک آؤٹ ہو رہا ہے۔",
        ),
        "action": {"type": "checkout"},
    }


def _is_stop_command(message: str) -> bool:
    if _is_checkout_request(message):
        return False
    if any(marker in message for marker in STOP_URDU_MARKERS):
        return True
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
        "reply": say(
            session,
            f"Done, {names} {size} size added to your cart.",
            f"Theek hai, {names} {size} size mein cart mein add kar diya.",
            f"ٹھیک ہے، {names} {size} سائز میں کارٹ میں شامل کر دیا ہے۔",
        ),
        "action": {"type": "add_multiple_to_cart", "items": action_items},
    }


def _is_quantity_follow_up(msg: str) -> bool:
    if _parse_size(msg):
        return False
    if _contains_any(msg, FOLLOW_UP_WORDS):
        return True
    return bool(re.search(r"\b(do|two|2|teen|three|3|char|chaar|four|4|five|5|ek|aik|one|1)\b", msg))


def _pending_action_from_quantity(
    qty: int,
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
                "quantity": max(1, qty),
                "size": pending_item.get("size"),
            }
        )
    if not action_items:
        return None

    names = _format_item_names([i["item"] for i in action_items])
    clear_pending(session)
    qty_label = f"{qty}x " if qty > 1 else ""
    return {
        "reply": say(
            session,
            f"Done, {qty_label}{names} added to your cart.",
            f"Theek hai, {qty_label}{names} cart mein add kar diya.",
            f"ٹھیک ہے، {qty_label}{names} کارٹ میں شامل کر دیا ہے۔",
        ),
        "action": {"type": "add_multiple_to_cart", "items": action_items},
    }


def _show_category_response(category: str, menu_items: list[dict], session: dict | None = None) -> dict:
    label = CATEGORY_LABELS[category]
    in_cat = [i for i in menu_items if i["category"] == category]
    names = _names_with_prices(in_cat)
    return {
        "reply": say(
            session or {},
            f"We have {len(in_cat)} {label.lower()}: {names}. Just say the name to add one!",
            f"Hamare paas {len(in_cat)} {label.lower()} hain: {names}. Naam bolen, main add kar dunga!",
            f"ہمارے پاس {len(in_cat)} {label.lower()} ہیں: {names}۔ نام بولیں، میں شامل کر دوں گا!",
        ),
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


def process_command(
    message: str,
    cart: list[CartItem],
    session_id: str | None = None,
    language: str | None = None,
) -> dict:
    session = get_session(session_id)
    resolve_language(session, language, message)
    remember_message(session, "user", message)

    match_text = expand_message_for_matching(message)
    msg = _normalize(match_text)

    if _is_stop_command(msg):
        remember_message(session, "user", message)
        return _finalize(session, {
            "reply": "",
            "action": {"type": "stop_speaking"},
            "source": "rules",
            "memory": snapshot(session),
        })

    if _message_requests_checkout(message, msg):
        result = _checkout_response(cart, session)
        remember_message(session, "ai", result["reply"])
        return _finalize(session, {**result, "source": "rules", "memory": snapshot(session)})

    rule_result = _process_command_rules(message, cart, session)
    final = _resolve_with_llm(message, cart, session, rule_result)
    remember_message(session, "ai", final["reply"])
    return _finalize(session, {**final, "memory": snapshot(session)})


def _llm_mode() -> str:
    return os.getenv("LLM_MODE", "openai_first").strip().lower()


def _openai_primary() -> bool:
    return _llm_mode() in ("openai_first", "smart", "openai")


def _action_safe_to_merge(action: dict) -> bool:
    """Do not let rules override OpenAI with a bad cart action (e.g. pizza without size)."""
    action_type = action.get("type")
    if action_type == "add_to_cart":
        item = action.get("item") or {}
        if item.get("category") == "pizzas":
            size = action.get("size")
            if not size or size not in VALID_PIZZA_SIZES:
                return False
    if action_type == "add_multiple_to_cart":
        for entry in action.get("items") or []:
            item = entry.get("item") or {}
            if item.get("category") == "pizzas":
                size = entry.get("size")
                if not size or size not in VALID_PIZZA_SIZES:
                    return False
    return True


def _merge_llm_with_rules(llm_result: dict, rule_result: dict, session: dict) -> dict:
    """OpenAI reply always wins; rules attach cart actions only when safe."""
    merged = dict(llm_result)
    if not merged.get("action") and rule_result.get("action"):
        action = rule_result["action"]
        if _action_safe_to_merge(action):
            merged["action"] = action
    if not str(merged.get("reply", "")).strip() and rule_result.get("reply"):
        merged["reply"] = rule_result["reply"]
    merged["reply"] = coerce_reply_language(session, str(merged.get("reply", "")))
    return merged


def _llm_fast_mode() -> bool:
    return os.getenv("LLM_FAST_MODE", "false").lower() in ("1", "true", "yes")


def _rules_answered_without_llm(rule_result: dict, session: dict) -> bool:
    """Rules already gave a concrete reply — skip LLM wait for instant response."""
    if rule_result.get("action"):
        return True
    reply = str(rule_result.get("reply", "")).strip()
    if not reply:
        return False
    if reply == generic_help_reply(session):
        return False
    if reply.startswith(GENERIC_FALLBACK_PREFIX):
        return False
    return True


def _is_generic_help_reply(session: dict, reply: str) -> bool:
    return reply.strip() == generic_help_reply(session).strip()


def _llm_on_generic_only() -> bool:
    return os.getenv("LLM_ON_GENERIC_ONLY", "false").lower() in ("1", "true", "yes")


def _resolve_with_llm(
    message: str,
    cart: list[CartItem],
    session: dict,
    rule_result: dict,
) -> dict:
    from services.llm_assistant import is_llm_enabled

    mode = _llm_mode()
    if not is_llm_enabled() or mode in ("rules", "rules_only", "off"):
        return {**rule_result, "source": "rules"}

    # OpenAI primary — natural replies; rules only as fallback + safe cart actions
    if _openai_primary():
        llm_result = _try_llm_with_timeout(message, cart, snapshot(session), session)
        if llm_result and str(llm_result.get("reply", "")).strip():
            merged = _merge_llm_with_rules(llm_result, rule_result, session)
            merged["source"] = llm_result.get("source", "openai")
            return merged
        return {**rule_result, "source": "rules"}

    reply = str(rule_result.get("reply", "")).strip()

    if _llm_fast_mode() and _rules_answered_without_llm(rule_result, session):
        return {**rule_result, "source": "rules"}

    if _llm_on_generic_only() and reply and not _is_generic_help_reply(session, reply):
        return {**rule_result, "source": "rules"}

    llm_result = _try_llm_with_timeout(message, cart, snapshot(session), session)
    if llm_result and str(llm_result.get("reply", "")).strip():
        merged = _merge_llm_with_rules(llm_result, rule_result, session)
        merged["source"] = llm_result.get("source", "openai")
        return merged

    return {**rule_result, "source": "rules"}


def _llm_timeout_seconds() -> float:
    try:
        return max(1.0, min(30.0, float(os.getenv("LLM_TIMEOUT_SECONDS", "10"))))
    except ValueError:
        return 10.0


def _try_llm_with_timeout(
    message: str,
    cart: list[CartItem],
    memory: dict,
    session: dict,
) -> dict | None:
    from services.llm_assistant import try_llm_command

    future = _llm_executor.submit(try_llm_command, message, cart, memory, session)
    try:
        return future.result(timeout=_llm_timeout_seconds())
    except TimeoutError:
        return None
    except Exception:
        return None


def _process_command_rules(message: str, cart: list[CartItem], session: dict) -> dict:
    match_text = expand_message_for_matching(message)
    msg = _normalize(match_text)
    menu_items = _load_menu_items()
    item_keywords = _build_item_keywords(menu_items)

    is_add = _contains_any(msg, ADD_WORDS)
    is_remove = _is_full_remove(msg)
    is_show = _contains_any(msg, SHOW_WORDS)
    is_menu_q = _is_menu_query(msg)
    matched_items = _match_items(msg, menu_items, item_keywords)
    matched_category = _match_category(msg)

    unavailable = _unavailable_item_response(msg, menu_items, session)
    if unavailable:
        return unavailable

    # --- Help ---
    if _contains_any(msg, HELP_WORDS):
        return {
            "reply": say(
                session,
                (
                    "I can help you browse our menu, add items, and checkout. "
                    "Try: 'what desserts do you have?', 'add a pepperoni pizza', "
                    "'which one is spicy?', or 'checkout'."
                ),
                (
                    "Main مینو dikha sakta hun, items add kar sakta hun aur checkout bhi. "
                    "Try karein: 'desserts dikhao', 'pepperoni pizza add karo', ya 'checkout'."
                ),
                (
                    "میں مینو دکھا سکتا ہوں، آئٹمز شامل کر سکتا ہوں اور checkout بھی۔ "
                    "کہیں: 'desserts dikhao'، 'pepperoni pizza add karo'، یا 'checkout'۔"
                ),
            ),
            "action": None,
        }

    # --- Greeting ---
    if any(_contains_word(msg, w) for w in GREETING_WORDS) and len(msg.split()) <= 6:
        recent = session.get("recent_messages", [])
        already_welcomed = any(
            m.get("role") == "ai" and "intezar" in m.get("text", "").lower()
            for m in recent[-4:]
        )
        if already_welcomed:
            return {
                "reply": say(
                    session,
                    "Yes, I'm here. Tell me what you'd like to add.",
                    "Ji, main yahan hun. Bata dein kya add karna hai.",
                    "جی، میں یہاں ہوں۔ بتائیں کیا add کرنا ہے۔",
                ),
                "action": None,
            }
        return {"reply": _welcome_reply(session), "action": None}

    # --- Checkout (instant — no LLM delay) ---
    if _message_requests_checkout(message, msg):
        return _checkout_response(cart, session)

    # --- Cart query ---
    if _contains_any(msg, CART_WORDS):
        if not cart:
            return {
                "reply": say(
                    session,
                    "Your cart is empty. What would you like to order?",
                    "Cart khali hai. Kya order karna chahte hain?",
                    "کارٹ خالی ہے۔ کیا آرڈر کرنا چاہیں گے؟",
                ),
                "action": None,
            }
        total = sum(i.price * i.quantity for i in cart)
        items_str = ", ".join(f"{i.quantity}x {i.name}" for i in cart)
        return {
            "reply": say(
                session,
                f"Your cart: {items_str}. Total is {_format_price(total)}.",
                f"Aap ka cart: {items_str}. Total {_format_price(total)} hai.",
                f"آپ کا کارٹ: {items_str}۔ کل {_format_price(total)} ہے۔",
            ),
            "action": None,
        }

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
            "reply": say(
                session,
                (
                    f"{item['name']} ({_format_price(item['price'])}): "
                    f"{item['description']}. Want me to add it to your cart?"
                ),
                (
                    f"{item['name']} ({_format_price(item['price'])}): "
                    f"{item['description']}. Cart mein add kar dun?"
                ),
                (
                    f"{item['name']} ({_format_price(item['price'])}): "
                    f"{item['description']}۔ کارٹ میں شامل کروں؟"
                ),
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
            "reply": say(
                session,
                f"Great question! I'd suggest: {names}. Just say the name to add one!",
                f"Bohat acha sawal! Main suggest karunga: {names}. Naam bolen, add kar dunga!",
                f"بہترین سوال! میں suggest کروں گا: {names}۔ نام بولیں، شامل کر دوں گا!",
            ),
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
            "reply": say(
                session,
                f"Our menu has {summary}. Which category would you like to explore?",
                f"Hamare مینو mein {summary} hain. Kaun si category dekhein?",
                f"ہمارے مینو میں {summary} ہیں۔ کون سی category دیکھیں؟",
            ),
            "action": {"type": "show_category", "category": "pizzas"},
        }

    # --- Price query (before category listing when item is known) ---
    if _contains_any(msg, PRICE_WORDS):
        if matched_items:
            item = matched_items[0]
            return {
                "reply": say(
                    session,
                    f"{item['name']} is {_format_price(item['price'])}. Shall I add it to your cart?",
                    f"{item['name']} {_format_price(item['price'])} ka hai. Cart mein add kar dun?",
                    f"{item['name']} {_format_price(item['price'])} کا ہے۔ کارٹ میں شامل کروں؟",
                ),
                "action": {"type": "show_category", "category": item["category"]},
            }
        if matched_category:
            in_cat = [i for i in menu_items if i["category"] == matched_category]
            return {
                "reply": say(
                    session,
                    f"Here are the prices: {_names_with_prices(in_cat)}.",
                    f"Yeh prices hain: {_names_with_prices(in_cat)}.",
                    f"یہ prices ہیں: {_names_with_prices(in_cat)}.",
                ),
                "action": {"type": "show_category", "category": matched_category},
            }
        cheapest = min(menu_items, key=lambda i: i["price"])
        priciest = max(menu_items, key=lambda i: i["price"])
        return {
            "reply": say(
                session,
                (
                    f"Prices range from {_format_price(cheapest['price'])} ({cheapest['name']}) "
                    f"to {_format_price(priciest['price'])} ({priciest['name']}). "
                    "Which item would you like to know about?"
                ),
                (
                    f"Prices {_format_price(cheapest['price'])} ({cheapest['name']}) se "
                    f"{_format_price(priciest['price'])} ({priciest['name']}) tak hain. "
                    "Kis item ka rate chahiye?"
                ),
                (
                    f"Prices {_format_price(cheapest['price'])} ({cheapest['name']}) se "
                    f"{_format_price(priciest['price'])} ({priciest['name']}) tak hain. "
                    "کس item کا rate چاہیے؟"
                ),
            ),
            "action": None,
        }

    # --- Fuzzy item match before broad category listing ---
    if not matched_items and matched_category and not is_menu_q:
        fuzzy = _fuzzy_suggest(msg, menu_items, item_keywords)
        fuzzy = [i for i in fuzzy if i["category"] == matched_category]
        if len(fuzzy) == 1:
            target = fuzzy[0]
            return _maybe_add_item(target, _parse_quantity(msg), msg, session)

    # --- Category menu query ("what do you have in desert/dessert") ---
    if matched_category and not matched_items and (is_menu_q or is_show or not is_add):
        return _show_category_response(matched_category, menu_items, session)

    # --- Recommendation ---
    if _contains_any(msg, RECOMMEND_WORDS):
        pool = menu_items
        if matched_category:
            pool = [i for i in pool if i["category"] == matched_category]
        top = sorted(pool, key=lambda i: i.get("sales_count", 0), reverse=True)[:3]
        names = ", ".join(i["name"] for i in top)
        category = matched_category or top[0]["category"]
        return {
            "reply": say(
                session,
                f"Our most popular picks: {names}. Say the name and I'll add it!",
                f"Hamari popular picks: {names}. Naam bolen, main add kar dunga!",
                f"ہماری مقبول picks: {names}۔ نام بولیں، میں شامل کر دوں گا!",
            ),
            "action": {"type": "show_category", "category": category},
        }

    # --- Quantity adjust (kam/zyada) before full remove ---
    qty_adjust = _quantity_adjust_response(msg, cart, session, menu_items, item_keywords)
    if qty_adjust:
        return qty_adjust

    # --- Remove entire item ---
    if is_remove:
        cart_ids = {i.id for i in cart}
        removable = [i for i in matched_items if i["id"] in cart_ids]
        if removable:
            target = removable[0]
            return {
                "reply": say(
                    session,
                    f"{target['name']} has been removed from your cart.",
                    f"{target['name']} cart se hata diya.",
                    f"{target['name']} کارٹ سے ہٹا دیا ہے۔",
                ),
                "action": {"type": "remove_from_cart", "item_id": target["id"]},
            }
        if matched_items:
            return {
                "reply": say(
                    session,
                    f"{matched_items[0]['name']} is not in your cart.",
                    f"{matched_items[0]['name']} aap ke cart mein nahi hai.",
                    f"{matched_items[0]['name']} آپ کے کارٹ میں نہیں ہے۔",
                ),
                "action": None,
            }
        return {
            "reply": say(
                session,
                "Which item would you like me to remove?",
                "Kaun sa item hataun?",
                "کون سا آئٹم ہٹاؤں؟",
            ),
            "action": None,
        }

    # --- Add ---
    if is_add and matched_items:
        target = matched_items[0]
        qty = _parse_quantity(msg)
        return _maybe_add_item(target, qty, msg, session)

    if is_add and matched_category == "pizzas" and not matched_items:
        generic = _generic_pizza_order_response(msg, session, menu_items)
        if generic:
            return generic

    if is_add and matched_category:
        in_cat = [i for i in menu_items if i["category"] == matched_category]
        return {
            "reply": say(
                session,
                f"Which one? We have: {_names_with_prices(in_cat)}.",
                f"Kaun sa? Hamare paas: {_names_with_prices(in_cat)}.",
                f"کون سا؟ ہمارے پاس: {_names_with_prices(in_cat)}.",
            ),
            "action": {"type": "show_category", "category": matched_category},
        }

    # --- Show category (explicit) ---
    if matched_category and is_show:
        return _show_category_response(matched_category, menu_items, session)

    # --- Item mentioned without verb → add ---
    if matched_items and not is_remove:
        target = matched_items[0]
        qty = _parse_quantity(msg)
        return _maybe_add_item(target, qty, msg, session)

    if re.search(r"\bpizza\b", msg) and not matched_items and not is_remove and not is_show:
        generic = _generic_pizza_order_response(msg, session, menu_items)
        if generic:
            return generic

    # --- Smart fallback: fuzzy match instead of generic error ---
    suggestions = _fuzzy_suggest(msg, menu_items, item_keywords)
    if suggestions:
        names = ", ".join(i["name"] for i in suggestions)
        return {
            "reply": say(
                session,
                f"Did you mean: {names}? Just say the name and I'll add it!",
                f"Kya aap keh rahe hain: {names}? Naam bolen, add kar dunga!",
                f"کیا آپ کہہ رہے ہیں: {names}؟ نام بولیں، شامل کر دوں گا!",
            ),
            "action": {"type": "show_category", "category": suggestions[0]["category"]},
        }

    # --- Final helpful fallback (never a dead end) ---
    return {
        "reply": generic_help_reply(session),
        "action": None,
    }
