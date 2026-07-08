"""Neural TTS — Pakistani Lahori Urdu (ur-PK) + English via Microsoft Edge."""

from __future__ import annotations

import asyncio
import os

import edge_tts

from services.tts_urdu import URDU_SCRIPT_RE, normalize_for_urdu_tts
from services.voice_text import strip_markdown_for_voice

VOICE_BY_LANG = {
    "en": os.getenv("TTS_VOICE_EN", "en-GB-RyanNeural"),
    "ur_script": os.getenv("TTS_VOICE_UR", "ur-PK-AsadNeural"),
    "ur_roman": os.getenv("TTS_VOICE_ROMAN", "ur-PK-AsadNeural"),
}

# Boy EN: Alfie = younger male; Girl EN: Libby = clear young female
VOICE_BY_LANG_GENDER: dict[tuple[str, str], str] = {
    ("en", "boy"): os.getenv("TTS_VOICE_EN_BOY", "en-GB-AlfieNeural"),
    ("en", "girl"): os.getenv("TTS_VOICE_EN_GIRL", "en-GB-LibbyNeural"),
    ("ur_script", "boy"): os.getenv("TTS_VOICE_UR_BOY", "ur-PK-AsadNeural"),
    ("ur_script", "girl"): os.getenv("TTS_VOICE_UR_GIRL", "ur-PK-UzmaNeural"),
    ("ur_roman", "boy"): os.getenv("TTS_VOICE_ROMAN_BOY", "ur-PK-AsadNeural"),
    ("ur_roman", "girl"): os.getenv("TTS_VOICE_ROMAN_GIRL", "ur-PK-UzmaNeural"),
}

RATE_BY_LANG = {
    "en": os.getenv("TTS_RATE_EN", "+8%"),
    "ur_roman": os.getenv("TTS_RATE_ROMAN", "+4%"),
    "ur_script": os.getenv("TTS_RATE_UR", "+4%"),
}

# Gender tuning — ur-PK: Asad (male) + Uzma (female), both soft/humanoid (matched efficiency).
RATE_BY_LANG_GENDER: dict[tuple[str, str], str] = {
    ("en", "boy"): os.getenv("TTS_RATE_EN_BOY", "+5%"),
    ("en", "girl"): os.getenv("TTS_RATE_EN_GIRL", "+5%"),
    ("ur_script", "boy"): os.getenv("TTS_RATE_UR_BOY", "+3%"),
    ("ur_script", "girl"): os.getenv("TTS_RATE_UR_GIRL", "+3%"),
    ("ur_roman", "boy"): os.getenv("TTS_RATE_ROMAN_BOY", "+3%"),
    ("ur_roman", "girl"): os.getenv("TTS_RATE_ROMAN_GIRL", "+3%"),
}

PITCH_BY_LANG_GENDER: dict[tuple[str, str], str] = {
    ("en", "boy"): os.getenv("TTS_PITCH_EN_BOY", "+2Hz"),
    ("en", "girl"): os.getenv("TTS_PITCH_EN_GIRL", "+3Hz"),
    # Soft youth — avoid high pitch (robotic) for both genders
    ("ur_script", "boy"): os.getenv("TTS_PITCH_UR_BOY", "+6Hz"),
    ("ur_script", "girl"): os.getenv("TTS_PITCH_UR_GIRL", "+5Hz"),
    ("ur_roman", "boy"): os.getenv("TTS_PITCH_ROMAN_BOY", "+6Hz"),
    ("ur_roman", "girl"): os.getenv("TTS_PITCH_ROMAN_GIRL", "+5Hz"),
}


def _normalize_gender(voice_gender: str | None) -> str:
    gender = (voice_gender or "boy").strip().lower()
    return gender if gender in ("girl", "boy") else "boy"


def _lang_key(language: str | None) -> str:
    key = (language or "ur_script").strip().lower()
    return key if key in ("en", "ur_roman", "ur_script") else "ur_script"


def _resolve_voice(language: str | None, text: str, voice_gender: str | None = None) -> str:
    key = _lang_key(language)
    gender = _normalize_gender(voice_gender)

    if key in ("en", "ur_roman", "ur_script"):
        return VOICE_BY_LANG_GENDER.get((key, gender), VOICE_BY_LANG.get(key, VOICE_BY_LANG["ur_script"]))

    if URDU_SCRIPT_RE.search(text or ""):
        return VOICE_BY_LANG_GENDER.get(("ur_script", gender), VOICE_BY_LANG["ur_script"])
    return VOICE_BY_LANG_GENDER.get(("ur_roman", gender), VOICE_BY_LANG["ur_roman"])


def _rate_for(language: str | None, voice_gender: str | None = None) -> str:
    key = _lang_key(language)
    gender = _normalize_gender(voice_gender)
    return RATE_BY_LANG_GENDER.get((key, gender), RATE_BY_LANG.get(key, RATE_BY_LANG["ur_script"]))


def _pitch_for(language: str | None, voice_gender: str | None = None) -> str:
    key = _lang_key(language)
    gender = _normalize_gender(voice_gender)
    return PITCH_BY_LANG_GENDER.get((key, gender), "+0Hz")


def _prepare_tts_text(text: str, language: str | None) -> str:
    cleaned = strip_markdown_for_voice(text, language)
    return normalize_for_urdu_tts(cleaned, language)


async def _synthesize(text: str, language: str | None, voice_gender: str | None = None) -> bytes:
    cleaned = _prepare_tts_text(text, language)
    if not cleaned:
        return b""

    gender = _normalize_gender(voice_gender)
    voice = _resolve_voice(language, cleaned, gender)
    rate = _rate_for(language, gender)
    pitch = _pitch_for(language, gender)

    communicate = edge_tts.Communicate(cleaned, voice, rate=rate, pitch=pitch)

    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            chunks.append(chunk["data"])
    return b"".join(chunks)


def synthesize_speech(text: str, language: str | None = None, voice_gender: str | None = None) -> bytes:
    try:
        return asyncio.run(_synthesize(text, language, voice_gender))
    except Exception:
        return asyncio.run(_synthesize(text, language, voice_gender))


def tts_status() -> dict:
    enabled = os.getenv("USE_EDGE_TTS", "true").lower() in ("1", "true", "yes")
    return {
        "tts_enabled": enabled,
        "tts_engine": "edge" if enabled else "browser",
        "tts_voice_ur": VOICE_BY_LANG["ur_script"],
        "tts_voice_roman": VOICE_BY_LANG["ur_roman"],
        "tts_voice_en_boy": VOICE_BY_LANG_GENDER[("en", "boy")],
        "tts_voice_en_girl": VOICE_BY_LANG_GENDER[("en", "girl")],
        "tts_voice_ur_boy": VOICE_BY_LANG_GENDER[("ur_script", "boy")],
        "tts_voice_ur_girl": VOICE_BY_LANG_GENDER[("ur_script", "girl")],
        "tts_pitch_ur_boy": PITCH_BY_LANG_GENDER[("ur_script", "boy")],
        "tts_pitch_ur_girl": PITCH_BY_LANG_GENDER[("ur_script", "girl")],
    }
