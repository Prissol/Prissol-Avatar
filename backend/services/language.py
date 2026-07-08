"""Language detection and localized reply helpers for JARVIS."""



from __future__ import annotations



import re

from typing import Literal



Language = Literal["en", "ur_roman", "ur_script"]



URDU_SCRIPT_RE = re.compile(r"[\u0600-\u06FF]")



ROMAN_URDU_HINTS = [

    "mujhe", "mujhay", "chahiye", "dikhao", "dikha", "dekhao", "batao", "bata do",

    "karo", "kar do", "kr do", "krdo", "kitna", "kitne", "salam", "assalam",

    "assalamu", "adaab", "theek", "nahi", "haan", "aur", "cart mein", "mera cart",

    "mera order", "order kar", "dena", "de do", "de dena", "hata", "nikal",

    "bill", "qeemat", "daam", "meetha", "ji ", " ji", "lagao", "laga do",

    "mangwao", "kya hai", "kya milta", "darmiyana", "chota", "bara", "bata dein",

    "sun raha", "samajh", "zaroor", "bilkul", "khush amdeed", "shukriya", "add ho",

    "cart mein", "order karna", "recommend karo", "spicy", "masala", "hun", "hai",

    "ho gaya", "chahiye", "madad", "bolen", "kijiye",

]



URDU_SCRIPT_TOKENS: dict[str, str] = {

    "مجھے": "mujhe chahiye",

    "چاہیے": "chahiye",

    "کارٹ": "cart",

    "دکھاؤ": "dikhao",

    "بتاؤ": "batao",

    "کر": "kar",

    "دو": "do",

    "بڑا": "large bara",

    "چھوٹا": "small chota",

    "درمیانہ": "medium",

    "بل": "bill checkout pay",
    "آرڈر": "order",
    "مکمل": "complete done order done mukammal",
    "ختم": "khatam done",
    "چیک": "check checkout",
    "آؤٹ": "out checkout",
    "ادائیگی": "payment pay",

    "ہٹا": "hata",

    "نکال": "nikal",

    "سلام": "salam",

    "جی": "ji",

    "پیپرونی": "pepperoni",

    "چکن": "chicken",

    "ٹکہ": "tikka",

    "فاجیتا": "fajita",

    "مرغ": "chicken",

    "پیزا": "pizza",

    "کوک": "coke",

    "پیپسی": "pepsi",

    "ڈیزرٹ": "dessert meetha",

    "میٹھا": "meetha dessert",

    "پانی": "pani water",

    "بریانی": "biryani",

}





def detect_language(message: str) -> Language:

    if URDU_SCRIPT_RE.search(message):

        return "ur_script"

    lowered = message.lower()

    if any(hint in lowered for hint in ROMAN_URDU_HINTS):

        return "ur_roman"

    return "en"





def resolve_language(

    session: dict,

    explicit: str | None,

    message: str,

) -> Language:

    """UI language selection always wins when the customer taps EN or Urdu."""

    if explicit in ("en", "ur_roman", "ur_script"):

        preferred: Language = explicit  # type: ignore[assignment]

    else:

        detected = detect_language(message)

        preferred = detected if detected != "en" else session.get("preferred_language", "ur_script")



    if preferred not in ("en", "ur_roman", "ur_script"):

        preferred = "ur_script"



    session["preferred_language"] = preferred

    return preferred





def say(

    session: dict,

    en: str,

    ur_roman: str | None = None,

    ur_script: str | None = None,

) -> str:

    lang: Language = session.get("preferred_language", "en")

    if lang == "ur_script" and ur_script:

        return ur_script

    if lang in ("ur_roman", "ur_script") and ur_roman:

        return ur_roman

    return en





def expand_message_for_matching(message: str) -> str:

    extra: list[str] = []

    for token, latin in URDU_SCRIPT_TOKENS.items():

        if token in message:

            extra.append(latin)

    if not extra:

        return message

    return f"{message} {' '.join(extra)}"





def language_instruction(session: dict) -> str:

    lang: Language = session.get("preferred_language", "en")

    if lang == "ur_script":

        return (

            "ACTIVE LANGUAGE: ur_script (Pakistani Lahori Urdu اردو).\n"

            "Reply ONLY in Urdu script. Warm Lahori tone — natural, polite, colloquial (جی، سن لیجیے، ٹھیک ہے).\n"
            "Never say جی right after السلام علیکم.\n"

            "Never stiff formal Urdu or Indian Hindi phrasing.\n"
            "Do NOT mix English sentences in Urdu mode (except item names/brand when required).\n"
            "Say menu as مینو in written replies (TTS speaks مے نو — Lahori accent).\n"
            "Never write meenu, may-noo, manyou, maanyou, or English menu in Urdu voice replies.\n"

            "For pizza: ask chicken یا beef, phir pasand (spicy یا classic یا vegetarian), phir size.\n"
            "Never use slash (/) or symbols in replies — say یا between options so voice does not read slash.\n"
            "Say brand as ڈومی نوز (Lahori do-mee-noz), never English Domino's in speech.\n"

            "FAQ: large = 8 slices, medium = 6, small = 4.\n"

            "Example: 'جی! Chicken Tikka medium چاہیے؟'"

        )

    if lang == "ur_roman":

        return (

            "ACTIVE LANGUAGE: ur_roman (Pakistani Lahori Roman Urdu).\n"

            "Reply ONLY in Roman Urdu with Lahore colloquial style (jee, sun lijiye, theek aa, acha, hor kuch).\n"
            "Never say jee right after Assalam o alaikum.\n"

            "Never Indian Hindi tone. Sound like a Lahore pizza shop staff member.\n"
            "Do NOT mix full English sentences in Roman Urdu mode (except item names/brand when required).\n"
            "For voice: write مینو in text (not may-noo, meenu, manyou, or English menu).\n"

            "For pizza: poochhein chicken ya beef, phir pasand, phir size small, medium, ya large.\n"
            "Never use slash (/) in replies — write 'ya' between options so TTS never says slash.\n"
            "Say brand as do mee noz pizza (Lahori accent), not English Domino's.\n"

            "FAQ: large mein 8 slices, medium mein 6, small mein 4.\n"

            "Example: 'Ji! Chicken Tikka medium chahiye?'"

        )

    return (

        "ACTIVE LANGUAGE: en (English).\n"

        "Reply ONLY in English. Natural and accurate.\n"
        "Do NOT include Urdu or Roman Urdu words in English mode.\n"
        "Never use markdown symbols like **, _, /, or bullets in replies.\n"
        "Write choices with 'or' (chicken or beef), never slash (chicken/beef).\n"

        "For pizza: ask chicken or beef, then preference, then size small, medium, or large.\n"

        "FAQ: large has 8 slices, medium 6, small 4.\n"

        "Example: 'Would you like Chicken Tikka in medium?'"

    )





GENERIC_HELP_EN = (

    "I can help you order! We have Pizzas, Sides, Drinks, and Desserts. "

    "Try: show pizzas, add a coke, or what do you recommend?"

)

GENERIC_HELP_UR_ROMAN = (

    "Ji bilkul! Main order mein madad kar sakta hun. Hamare paas Pizzas, Sides, Drinks aur Desserts hain. "

    "Aap bolen: pizzas dikhao, pepperoni add karo, ya recommend karo."

)

GENERIC_HELP_UR_SCRIPT = (

    "جی بالکل! میں آرڈر میں مدد کر سکتا ہوں۔ ہمارے پاس Pizzas، Sides، Drinks اور Desserts ہیں۔ "

    "آپ کہیں: pizzas dikhao، pepperoni add karo، یا recommend karo۔"

)





def generic_help_reply(session: dict) -> str:

    return say(session, GENERIC_HELP_EN, GENERIC_HELP_UR_ROMAN, GENERIC_HELP_UR_SCRIPT)





def reply_matches_language(session: dict, reply: str) -> bool:

    lang: Language = session.get("preferred_language", "en")

    text = reply.strip()

    if not text or lang == "en":

        return True

    if lang == "ur_script":

        return bool(URDU_SCRIPT_RE.search(text))

    if any(h in text.lower() for h in ROMAN_URDU_HINTS):

        return True

    if text.startswith("I can help you order") or text.startswith("Hello! Welcome"):

        return False

    return not text.isascii()





def coerce_reply_language(session: dict, reply: str) -> str:

    lang: Language = session.get("preferred_language", "en")

    if lang == "en" or not reply.strip():

        return reply

    if reply_matches_language(session, reply):

        return reply



    lowered = reply.lower()



    if "i can help you order" in lowered or reply.startswith("I can help"):

        return generic_help_reply(session)



    if "added to your cart" in lowered or "add ho gaya" in lowered:

        item = reply.split(" added")[0].split(" cart")[0].strip()

        if "x " in item:

            item = item.split("x ", 1)[-1]

        return say(

            session,

            reply,

            f"Ji! {item} cart mein add ho gaya. Aur kuch chahiye?",

            f"جی! {item} کارٹ میں شامل ہو گیا۔ اور کچھ چاہیے؟",

        )



    if "removed from your cart" in lowered or "hata diya" in lowered:

        item = reply.split(" has been")[0].split(" cart")[0].strip()

        return say(

            session,

            reply,

            f"Theek hai, {item} cart se hata diya.",

            f"ٹھیک ہے، {item} کارٹ سے ہٹا دیا۔",

        )



    if "cart is empty" in lowered:

        return say(

            session,

            reply,

            "Aap ka cart khali hai. Pehle kuch order karein.",

            "آپ کا کارٹ خالی ہے۔ پہلے کچھ آرڈر کریں۔",

        )



    if (
        "starting checkout" in lowered
        or "checkout shuru" in lowered
        or "checkout ho raha" in lowered
        or "proceeding to checkout" in lowered
    ):
        return say(
            session,
            reply,
            "Theek hai! Order complete — checkout ho raha hai.",
            "ٹھیک ہے! آرڈر مکمل — چیک آؤٹ ہو رہا ہے۔",
        )



    if reply.startswith("Our most popular picks") or "popular picks" in lowered:

        names = reply.replace("Our most popular picks:", "").split(". Say")[0].strip()

        return say(

            session,

            reply,

            f"Hamari popular picks: {names}. Naam bolen, main add kar dunga!",

            f"ہماری مقبول picks: {names}۔ نام بولیں، میں شامل کر دوں گا!",

        )



    if reply.startswith("Here are our") or "here are our" in lowered:

        return say(

            session,

            reply,

            "Screen par مینو dekh lein. Jo item chahiye naam bolen, main add kar dunga.",

            "اسکرین پر مینو دیکھ لیں۔ جو item چاہیے نام بولیں، میں شامل کر دوں گا۔",

        )



    if "unable to reach" in lowered or "backend" in lowered:

        return say(

            session,

            reply,

            "Server se rabta nahi ho raha. Thori dair baad dubara try karein.",

            "سرور سے رابطہ نہیں ہو رہا۔ تھوڑی دیر بعد دوبارہ کوشش کریں۔",

        )



    return generic_help_reply(session)


