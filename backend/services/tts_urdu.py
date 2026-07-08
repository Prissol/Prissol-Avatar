"""Urdu TTS normalization — Pakistani Lahori accent via ur-PK-AsadNeural + Urdu script."""

from __future__ import annotations

import re

URDU_SCRIPT_RE = re.compile(r"[\u0600-\u06FF]")

# Lahori Pakistani pronunciation for Domino's — ur-PK AsadNeural reads this clearly (do-mee-noz)
DOMINOS_BRAND_TTS = "ڈومی نوز"
PIZZA_TTS = "پیزا"

# Brand names — longest match first (TTS only, not UI display)
BRAND_TTS_PATTERNS: tuple[tuple[str, str], ...] = (
    (r"Domino['']?s\s+Pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"Domino['']?s", DOMINOS_BRAND_TTS),
    (r"Dominos\s+Pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"Dominos", DOMINOS_BRAND_TTS),
    (r"ڈومینوز\s+پیزا", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"ڈومینوز", DOMINOS_BRAND_TTS),
    (r"ڈومینو\s+پیزا", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"ڈومینو", DOMINOS_BRAND_TTS),
    (r"prissol\s+pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"prissol", DOMINOS_BRAND_TTS),
)


def apply_brand_pronunciation(text: str) -> str:
    """Domino's → Lahori Urdu phonetic form for natural ur-PK TTS."""
    out = text
    for pattern, replacement in BRAND_TTS_PATTERNS:
        out = re.sub(pattern, replacement, out, flags=re.IGNORECASE)
    return out


MENU_TTS_URDU = "مینو"
# Lahori spoken form for ur-PK neural voice (like ڈومی نوز) — not meenu / manyou / English menu
MENU_TTS_SPOKEN = "مے نو"

_MENU_MISPRONOUNCE_RE = re.compile(
    r"\b(?:may-noo|maay-noo|maynoo|manyou|maanyou|menyou|meenu|menue|minoo|mainoo|manuu|menu)\b",
    re.IGNORECASE,
)


def apply_menu_pronunciation(text: str) -> str:
    """TTS only: natural Lahori 'menu' — never meenu, may-noo, manyou, or English menu."""
    out = _MENU_MISPRONOUNCE_RE.sub(MENU_TTS_SPOKEN, text)
    out = out.replace("مینو", MENU_TTS_SPOKEN)
    out = out.replace("مینيو", MENU_TTS_SPOKEN)
    return out


_SALAM_JEE_PATTERNS: tuple[tuple[str, str], ...] = (
    (r"(السلام\s+علیکم)\s+جی([!.،,\s]|$)", r"\1\2"),
    (r"(assalaam\s+o\s+alaikum)\s+jee\b", r"\1"),
    (r"(assalam\s+o\s+alaikum)\s+jee\b", r"\1"),
    (r"(assalamu\s+alaikum)\s+jee\b", r"\1"),
    (r"(salam\s+o\s+alaikum)\s+jee\b", r"\1"),
    (r"(assalaam\s+o\s+alaikum)\s+ji\b", r"\1"),
    (r"(assalam\s+o\s+alaikum)\s+ji\b", r"\1"),
)


def strip_jee_after_salam(text: str) -> str:
    """Never say jee/ji right after Assalam o alaikum."""
    out = text
    for pattern, replacement in _SALAM_JEE_PATTERNS:
        out = re.sub(pattern, replacement, out, flags=re.IGNORECASE)
    return out

# English / Roman tokens → Urdu script for AsadNeural (TTS only, not display text)
URDU_SCRIPT_TTS_MAP: tuple[tuple[str, str], ...] = (
    (r"\bmenu\b", "مینو"),
    (r"\bcart\b", "کارٹ"),
    (r"\bcheckout\b", "چیک آؤٹ"),
    (r"\bsmall\b", "سمال"),
    (r"\bmedium\b", "میڈیم"),
    (r"\blarge\b", "لارج"),
    (r"\bsmall\b", "سمال"),
    (r"\bchicken\b", "چکن"),
    (r"\bbeef\b", "بیف"),
    (r"\bpizza\b", "پیزا"),
    (r"\bpizzas\b", "پیزاز"),
    (r"\badd\b", "شامل"),
    (r"\border\b", "آرڈر"),
    (r"\bbill\b", "بل"),
    (r"\btotal\b", "ٹوٹل"),
    (r"\bscreen\b", "اسکرین"),
    (r"\bintezar\b", "انتظار"),
    (r"\bwait\b", "انتظار"),
    (r"\bPepperoni\b", "پیپرونی"),
    (r"\bMargherita\b", "مارگریٹا"),
    (r"\bHawaiian\b", "Hawaiian"),
    (r"\bBBQ\b", "بی بی کیو"),
    (r"\bTikka\b", "ٹکہ"),
    (r"\bFajita\b", "فاجیتا"),
    (r"\bVeggie\b", "ویجی"),
    (r"\bSupreme\b", "سپریم"),
    (r"\bSides\b", "سائیڈز"),
    (r"\bDrinks\b", "ڈرنکس"),
    (r"\bDesserts\b", "میٹھا"),
    (r"\bGarlic\b", "گارلک"),
    (r"\bBread\b", "بریڈ"),
    (r"\bWings\b", "ونگز"),
    (r"\bCoke\b", "کوک"),
    (r"\bPepsi\b", "پیپسی"),
    (r"\bDomino['']?s\s+Pizza\b", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"\bDomino['']?s\b", DOMINOS_BRAND_TTS),
    (r"\bDominos\s+Pizza\b", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    (r"\bDominos\b", DOMINOS_BRAND_TTS),
    (r"\bRs\b", "روپے"),
    (r"\brupees\b", "روپے"),
    (r"\brupay\b", "روپے"),
)

# Menu item full names (longest first)
ITEM_NAME_TTS_URDU: tuple[tuple[str, str], ...] = (
    ("Chicken Tikka Pizza", "چکن ٹکہ پیزا"),
    ("BBQ Chicken Pizza", "بی بی کیو چکن پیزا"),
    ("Veggie Supreme Pizza", "ویجی سپریم پیزا"),
    ("Pepperoni Pizza", "پیپرونی پیزا"),
    ("Margherita Pizza", "مارگریٹا پیزا"),
    ("Hawaiian Pizza", "Hawaiian پیزا"),
    ("Fajita Pizza", "فاجیتا پیزا"),
    ("Garlic Bread", "گارلک بریڈ"),
    ("Chicken Wings", "چکن ونگز"),
    ("Loaded Fries", "لوڈed فرائز"),
    ("Mozzarella Sticks", "موزاریلا اسٹکس"),
    ("Onion Rings", "آنیئن رنگز"),
    ("Caesar Salad", "سیزر سلاد"),
    ("Chocolate Brownie", "چاکلیٹ براؤنی"),
    ("Chocolate Milkshake", "چاکلیٹ ملک شیک"),
    ("Vanilla Ice Cream", "ونila آئس کریم"),
)

# Lahori Roman Urdu — pronunciation hints before Urdu-script conversion
ROMAN_TTS_REPLACEMENTS: tuple[tuple[str, str], ...] = (
    (r"\bassalam o alaikum\b", "assalaam o alaikum"),
    (r"\bassalamu alaikum\b", "assalaam o alaikum"),
    (r"\bsun lijiye\b", "sun lijiye"),
    (r"\bsuniye\b", "sun lijiye"),
    (r"\btheek aa\b", "theek aa"),
    (r"\btheek hai\b", "theek ay"),
    (r"\bji jee\b", "jee jee"),
    (r"\bji\b", "jee"),
    (r"\bchahiye\b", "chaahiye"),
    (r"\bintezar\b", "intezaar"),
    (r"\bkhush amdeed\b", "khush aamdeed"),
    (r"\bhor kuch\b", "aur kuch"),
    (r"\bhor\b", "aur"),
    (r"\bacha\b", "achha"),
    (r"\btheek\b", "theek"),
    (r"\bhaan\b", "haan"),
    (r"\bhan\b", "haan"),
    (r"\bha\b", "haan"),
    (r"\bmedium\b", "mee-dium"),
    (r"\blarge\b", "laarj"),
    (r"\bchicken\b", "chik-in"),
    (r"\bbeef\b", "beef"),
    (r"\bcart\b", "kaart"),
    (r"\bbata dein\b", "bataa dein"),
    (r"\bbatao\b", "bataao"),
    (r"\bbata dein na\b", "bataa dein na"),
    (r"\bdomino's pizza\b", "do mee noz pizza"),
    (r"\bdominos pizza\b", "do mee noz pizza"),
    (r"\bdomino's\b", "do mee noz"),
    (r"\bdominos\b", "do mee noz"),
    (r"\bmenu\b", MENU_TTS_URDU),
)

# Roman → Urdu script (longest phrases first) so ur-PK voice sounds Lahori, not English-accent Roman
LAHORI_ROMAN_TO_URDU: tuple[tuple[str, str], ...] = (
    ("assalaam o alaikum", "السلام علیکم"),
    ("assalam o alaikum", "السلام علیکم"),
    ("do mee noz pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    ("do mee noz", DOMINOS_BRAND_TTS),
    ("domino's pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    ("dominos pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    ("domino's", DOMINOS_BRAND_TTS),
    ("dominos", DOMINOS_BRAND_TTS),
    ("prissol pizza", f"{DOMINOS_BRAND_TTS} {PIZZA_TTS}"),
    ("khush aamdeed", "خوش آمدید"),
    ("khush amdeed", "خوش آمدید"),
    ("sun lijiye", "سن لیجیے"),
    ("bataa dein na", "بتا دیں نا"),
    ("bata dein na", "بتا دیں نا"),
    ("bataa dein", "بتا دیں"),
    ("bata dein", "بتا دیں"),
    ("bataao", "بتاؤ"),
    ("batao", "بتاؤ"),
    ("intezar kar raha hun", "انتظار کر رہا ہوں"),
    ("intezaar kar raha hun", "انتظار کر رہا ہوں"),
    ("jawab ka intezar", "جواب کا انتظار"),
    ("cart mein add ho gaya", "کارٹ میں شامل ہو گیا"),
    ("cart se hata diya", "کارٹ سے ہٹا دیا"),
    ("cart khali hai", "کارٹ خالی ہے"),
    ("aur kuch chahiye", "اور کچھ چاہیے"),
    ("hor kuch chahiye", "اور کچھ چاہیے"),
    ("screen par hai", "اسکرین پر ہے"),
    ("screen par dekh lein", "اسکرین پر دیکھ لیں"),
    ("menu batao", "مینو بتاؤ"),
    ("poora menu", "پورا مینو"),
    ("hamara menu", "ہمارا مینو"),
    ("full menu", "پورا مینو"),
    ("may-noo", MENU_TTS_SPOKEN),
    ("meenu", MENU_TTS_SPOKEN),
    ("manyou", MENU_TTS_SPOKEN),
    ("maanyou", MENU_TTS_SPOKEN),
    ("checkout ho raha hai", "چیک آؤٹ ہو رہا ہے"),
    ("theek ay", "ٹھیک اے"),
    ("theek aa", "ٹھیک آ"),
    ("theek hai", "ٹھیک ہے"),
    ("ji bilkul", "جی بالکل"),
    ("jee jee", "جی جی"),
    ("maaf kijiye", "معاف کیجیے"),
    ("chup ho jata hun", "چپ ہو جاتا ہوں"),
    ("add karo", "شامل کرو"),
    ("add ho gaya", "شامل ہو گیا"),
    ("order karein", "آرڈر کریں"),
    ("order complete", "آرڈر مکمل"),
    ("chicken lenge", "چکن لیں گے"),
    ("beef lenge", "بیف لیں گے"),
    ("pasand hai", "پسند ہے"),
    ("chaahiye", "چاہیے"),
    ("chahiye", "چاہیے"),
    ("mujhe", "مجھے"),
    ("aap ke", "آپ کے"),
    ("aap ka", "آپ کا"),
    ("aap ki", "آپ کی"),
    ("aap", "آپ"),
    ("mein", "میں"),
    ("cart mein", "کارٹ میں"),
    ("cart se", "کارٹ سے"),
    ("cart", "کارٹ"),
    ("menu", "مینو"),
    ("checkout", "چیک آؤٹ"),
    ("order", "آرڈر"),
    ("chicken", "چکن"),
    ("beef", "بیف"),
    ("pepperoni", "پیپرونی"),
    ("small", "سمال"),
    ("medium", "میڈیم"),
    ("large", "لارج"),
    ("pizza", "پیزا"),
    ("pizzas", "پیزاز"),
    ("bilkul", "بالکل"),
    ("theek", "ٹھیک"),
    ("achha", "اچھا"),
    ("acha", "اچھا"),
    ("aur", "اور"),
    ("hor", "اور"),
    ("kuch", "کچھ"),
    ("nahi", "نہیں"),
    ("na", "نا"),
    ("haan", "ہاں"),
    ("jee", "جی"),
    ("ji", "جی"),
    ("hai", "ہے"),
    ("hain", "ہیں"),
    ("hun", "ہوں"),
    ("ho", "ہو"),
    ("kar", "کر"),
    ("dein", "دیں"),
    ("den", "دیں"),
    ("bolen", "بولیں"),
    ("karo", "کرو"),
    ("karein", "کریں"),
    ("dikhao", "دکھاؤ"),
    ("madad", "مدد"),
    ("intezar", "انتظار"),
    ("intezaar", "انتظار"),
    ("par", "پر"),
    ("se", "سے"),
    ("ko", "کو"),
    ("ka", "کا"),
    ("ke", "کے"),
    ("ki", "کی"),
    ("rupay", "روپے"),
    ("rupees", "روپے"),
)


def roman_to_urdu_script_for_tts(text: str) -> str:
    """Convert Lahori Roman Urdu to Urdu script for ur-PK neural voice (TTS only)."""
    out = apply_brand_pronunciation(text.strip())
    if not out or (URDU_SCRIPT_RE.search(out) and not re.search(r"[A-Za-z]", out)):
        return out

    for eng, urdu in ITEM_NAME_TTS_URDU:
        out = re.sub(re.escape(eng), urdu, out, flags=re.IGNORECASE)

    lower = out.lower()
    for roman, urdu in LAHORI_ROMAN_TO_URDU:
        lower = lower.replace(roman, urdu)

    return apply_menu_pronunciation(apply_brand_pronunciation(lower))


def normalize_for_urdu_tts(text: str, language: str | None) -> str:
    """Adjust text for Edge TTS pronunciation without changing UI text."""
    lang = (language or "ur_script").strip().lower()
    out = text.strip()
    if not out:
        return ""

    out = re.sub(r"\s+", " ", out)
    out = out.replace(" — ", ", ").replace(" – ", ", ").replace(" | ", ", ")
    out = re.sub(r"(\d+)x\s", r"\1 ", out, flags=re.IGNORECASE)
    out = strip_jee_after_salam(out)

    if lang in ("ur_script", "ur_roman"):
        out = apply_brand_pronunciation(out)
        out = apply_menu_pronunciation(out)

    if lang == "ur_script":
        for eng, urdu in ITEM_NAME_TTS_URDU:
            out = out.replace(eng, urdu)
        for pattern, replacement in URDU_SCRIPT_TTS_MAP:
            out = re.sub(pattern, replacement, out, flags=re.IGNORECASE)
        # Prices: "1,899" → "اٹھارہ سو ننانوے" too heavy; keep digits with روپے
        out = re.sub(r"Rs\s*([\d,]+)", r"روپے \1", out, flags=re.IGNORECASE)
        return apply_menu_pronunciation(apply_brand_pronunciation(strip_jee_after_salam(out)))

    if lang == "ur_roman":
        for pattern, replacement in ROMAN_TTS_REPLACEMENTS:
            out = re.sub(pattern, replacement, out, flags=re.IGNORECASE)
        out = re.sub(r"Rs\s*([\d,]+)", r"rupay \1", out, flags=re.IGNORECASE)
        # Urdu script → ur-PK Asad sounds Lahori/Pakistani; Roman alone sounds foreign
        return strip_jee_after_salam(roman_to_urdu_script_for_tts(out))

    return out
