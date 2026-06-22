"""Download verified food images with fallback URLs per item."""

from __future__ import annotations

import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
IMG_DIR = ROOT / "frontend" / "public" / "images"
UA = "Mozilla/5.0 (compatible; PrissolKiosk/1.0)"
MIN_BYTES = 15_000

# Multiple candidate URLs per item — first successful download wins
IMAGE_CANDIDATES: dict[str, list[str]] = {
    "chicken-tikka-pizza.jpg": ["https://foodish-api.com/images/pizza/pizza3.jpg"],
    "pepperoni-pizza.jpg": ["https://foodish-api.com/images/pizza/pizza1.jpg"],
    "fajita-pizza.jpg": ["https://foodish-api.com/images/pizza/pizza5.jpg"],
    "bbq-chicken-pizza.jpg": ["https://foodish-api.com/images/pizza/pizza7.jpg"],
    "margherita-pizza.jpg": ["https://foodish-api.com/images/pizza/pizza2.jpg"],
    "veggie-supreme-pizza.jpg": [
        "https://images.unsplash.com/photo-1571997478779-2adcbbe9ab2f?w=800&q=80",
    ],
    "hawaiian-pizza.jpg": ["https://foodish-api.com/images/pizza/pizza15.jpg"],
    "garlic-bread.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/8/8f/Garlic_bread_%281%29.jpg",
        "https://images.pexels.com/photos/1775043/pexels-photo-1775043.jpeg?auto=compress&w=800",
    ],
    "chicken-wings.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/6/6c/Buffalo_wings-2.jpg",
        "https://images.pexels.com/photos/2338407/pexels-photo-2338407.jpeg?auto=compress&w=800",
    ],
    "loaded-fries.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/8/83/French_Fries.JPG",
        "https://images.pexels.com/photos/1893556/pexels-photo-1893556.jpeg?auto=compress&w=800",
    ],
    "mozzarella-sticks.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/9/9f/Mozzarella_sticks.jpg",
        "https://images.pexels.com/photos/4109111/pexels-photo-4109111.jpeg?auto=compress&w=800",
    ],
    "onion-rings.jpg": [
        "https://images.unsplash.com/photo-1639024471283-03518883512d?w=800&q=80",
    ],
    "caesar-salad.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/9/94/Caesar_salad_%282%29.jpg",
        "https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?auto=compress&w=800",
    ],
    "coke.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/c/ce/Coca-Cola_bottle.jpg",
        "https://images.pexels.com/photos/50593/coca-cola-cold-drink-soft-drink-coke-50593.jpeg?auto=compress&w=800",
    ],
    "drinks-sprite.jpg": [
        "https://images.unsplash.com/photo-1632459250869-dff3ea071113?fm=jpg&q=80&w=800&auto=format&fit=crop",
    ],
    "mineral-water.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/b/b6/Water_bottle%2C_PET.jpg",
        "https://images.pexels.com/photos/416528/pexels-photo-416528.jpeg?auto=compress&w=800",
    ],
    "fanta.jpg": [
        "https://upload.wikimedia.org/wikipedia/commons/0/05/Orangeade.jpg",
        "https://images.pexels.com/photos/1435735/pexels-photo-1435735.jpeg?auto=compress&w=800",
    ],
    "drinks-iced-tea.jpg": [
        "https://images.unsplash.com/photo-1563227812-0ea4c22e6cc8?w=800&q=80",
    ],
    "drinks-chocolate-milkshake.jpg": [
        "https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=800&q=80",
    ],
    "chocolate-lava-cake.jpg": ["https://foodish-api.com/images/dessert/dessert1.jpg"],
    "brownie.jpg": ["https://foodish-api.com/images/dessert/dessert3.jpg"],
    "ice-cream-sundae.jpg": ["https://foodish-api.com/images/dessert/dessert5.jpg"],
    "cheesecake.jpg": [
        "https://images.unsplash.com/photo-1768341857441-9084cfd8676e?fm=jpg&q=80&w=800&auto=format&fit=crop",
    ],
    "cookie-dough.jpg": ["https://foodish-api.com/images/dessert/dessert9.jpg"],
}


def download(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=90) as resp:
        return resp.read()


def is_valid_image(data: bytes) -> bool:
    if len(data) < MIN_BYTES:
        return False
    # JPEG or PNG magic bytes
    return data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n"


def main() -> None:
    IMG_DIR.mkdir(parents=True, exist_ok=True)
    failed: list[str] = []

    for filename, urls in IMAGE_CANDIDATES.items():
        dest = IMG_DIR / filename
        saved = False
        for url in urls:
            try:
                time.sleep(1.5)  # avoid Wikimedia rate limits
                data = download(url)
                if is_valid_image(data):
                    dest.write_bytes(data)
                    print(f"OK    {filename:30} {len(data):>8} bytes  <- {url[:60]}...")
                    saved = True
                    break
                print(f"SKIP  {filename:30} too small from {url[:50]}")
            except Exception as exc:
                print(f"FAIL  {filename:30} {url[:50]}... -> {exc}")
        if not saved:
            failed.append(filename)

    if failed:
        print(f"\nFailed: {failed}")
        raise SystemExit(1)
    print(f"\nAll {len(IMAGE_CANDIDATES)} images OK")


if __name__ == "__main__":
    main()
