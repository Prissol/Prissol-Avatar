"""AI Checkout Engine — suggests relevant add-ons based on cart analysis."""

from __future__ import annotations

import json
from pathlib import Path

from models.schemas import CartItem, Suggestion

MENU_PATH = Path(__file__).resolve().parent.parent / "data" / "menu.json"
MAX_SUGGESTIONS = 3

REASONS: dict[str, str] = {
    "drinks": "Bestseller — perfect pairing with your meal!",
    "sides": "Top-selling side to complete your order",
    "desserts": "Customer favorite — sweet finish to your meal",
}


def _load_menu_items() -> list[dict]:
    with open(MENU_PATH, encoding="utf-8") as f:
        data = json.load(f)
    items: list[dict] = []
    for category in data["categories"]:
        items.extend(category["items"])
    return items


def _cart_categories(cart: list[CartItem]) -> set[str]:
    return {item.category for item in cart}


def _cart_item_ids(cart: list[CartItem]) -> set[str]:
    return {item.id for item in cart}


def _has_pizza(categories: set[str]) -> bool:
    return "pizzas" in categories


def _pick_from_category(
    menu_items: list[dict],
    category: str,
    exclude_ids: set[str],
    limit: int,
) -> list[dict]:
    candidates = [
        item for item in menu_items if item["category"] == category and item["id"] not in exclude_ids
    ]
    # Most sellable items first
    candidates.sort(key=lambda item: item.get("sales_count", 0), reverse=True)
    return candidates[:limit]


def generate_suggestions(cart: list[CartItem]) -> list[Suggestion]:
    """
    Analyze cart and return up to 3 relevant add-on suggestions.

    Rules:
    - If pizza only: suggest drink and side
    - If drink already exists: suggest side
    - If side already exists: suggest dessert
    - Never suggest items already in cart
    """
    if not cart:
        return []

    menu_items = _load_menu_items()
    categories = _cart_categories(cart)
    in_cart = _cart_item_ids(cart)
    suggestions: list[dict] = []
    remaining = MAX_SUGGESTIONS

    has_drink = "drinks" in categories
    has_side = "sides" in categories
    has_dessert = "desserts" in categories
    has_pizza = _has_pizza(categories)

    # Pizza-only cart: prioritize drink + side
    if has_pizza and not has_drink and remaining > 0:
        picks = _pick_from_category(menu_items, "drinks", in_cart, 1)
        suggestions.extend(picks)
        in_cart |= {p["id"] for p in picks}
        remaining -= len(picks)

    if has_pizza and not has_side and remaining > 0:
        picks = _pick_from_category(menu_items, "sides", in_cart, 1)
        suggestions.extend(picks)
        in_cart |= {p["id"] for p in picks}
        remaining -= len(picks)

    # Drink exists but no side
    if has_drink and not has_side and remaining > 0:
        picks = _pick_from_category(menu_items, "sides", in_cart, 1)
        suggestions.extend(picks)
        in_cart |= {p["id"] for p in picks}
        remaining -= len(picks)

    # Side exists but no dessert
    if has_side and not has_dessert and remaining > 0:
        picks = _pick_from_category(menu_items, "desserts", in_cart, 1)
        suggestions.extend(picks)
        in_cart |= {p["id"] for p in picks}
        remaining -= len(picks)

    # Non-pizza carts: suggest complementary categories
    if not has_pizza and remaining > 0:
        if not has_drink:
            picks = _pick_from_category(menu_items, "drinks", in_cart, min(1, remaining))
            suggestions.extend(picks)
            in_cart |= {p["id"] for p in picks}
            remaining -= len(picks)
        if remaining > 0 and not has_side:
            picks = _pick_from_category(menu_items, "sides", in_cart, min(1, remaining))
            suggestions.extend(picks)

    return [
        Suggestion(
            id=item["id"],
            name=item["name"],
            description=item["description"],
            price=item["price"],
            image=item["image"],
            category=item["category"],
            reason=REASONS.get(item["category"], "Recommended for you"),
        )
        for item in suggestions[:MAX_SUGGESTIONS]
    ]
