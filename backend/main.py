import json
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from models.schemas import (
    AICommandRequest,
    AICommandResponse,
    CheckoutRequest,
    CheckoutResponse,
    SpeakRequest,
)
from services.ai_assistant import process_command
from services.checkout_ai import generate_suggestions
from services.llm_assistant import llm_status
from services.tts import synthesize_speech, tts_status

MENU_PATH = Path(__file__).resolve().parent / "data" / "menu.json"

load_dotenv(Path(__file__).resolve().parent / ".env")

from services.secrets import ensure_openai_api_key

ensure_openai_api_key()

app = FastAPI(title="AI Smart Kiosk API", version="1.0.0")


def _cors_settings() -> dict:
    """Local dev by default; open up for demo/cloud via env."""
    if os.getenv("CORS_ALLOW_ALL", "").lower() in ("1", "true", "yes"):
        return {"allow_origins": ["*"], "allow_credentials": False}

    extra_origins = [
        o.strip()
        for o in os.getenv("CORS_ORIGINS", "").split(",")
        if o.strip()
    ]
    if extra_origins:
        return {"allow_origins": extra_origins, "allow_credentials": True}

    origin_regex = os.getenv(
        "CORS_ORIGIN_REGEX",
        r"https?://(localhost|127\.0\.0\.1)(:\d+)?|https://.*\.(vercel\.app|onrender\.com|trycloudflare\.com|ngrok-free\.app|ngrok\.io)",
    )
    return {"allow_origin_regex": origin_regex, "allow_credentials": True}


app.add_middleware(CORSMiddleware, allow_methods=["*"], allow_headers=["*"], **_cors_settings())


@app.get("/")
def root():
    return {"status": "ok", "service": "AI Smart Kiosk API", "docs": "/docs"}


@app.get("/menu")
def get_menu():
    with open(MENU_PATH, encoding="utf-8") as f:
        return json.load(f)


@app.post("/checkout", response_model=CheckoutResponse)
def checkout(request: CheckoutRequest):
    suggestions = generate_suggestions(request.cart)
    return CheckoutResponse(suggestions=suggestions)


@app.post("/ai/command", response_model=AICommandResponse)
def ai_command(request: AICommandRequest):
    result = process_command(
        request.message,
        request.cart,
        request.session_id,
        request.language,
    )
    return AICommandResponse(
        reply=result["reply"],
        action=result["action"],
        source=result.get("source", "rules"),
        memory=result.get("memory"),
    )


@app.post("/ai/speak")
def ai_speak(request: SpeakRequest):
    if os.getenv("USE_EDGE_TTS", "true").lower() not in ("1", "true", "yes"):
        raise HTTPException(status_code=503, detail="Edge TTS disabled")

    text = request.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Empty text")

    try:
        audio = synthesize_speech(text, request.language, request.voice_gender)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"TTS failed: {exc}") from exc

    if not audio:
        raise HTTPException(status_code=502, detail="TTS returned empty audio")

    return Response(content=audio, media_type="audio/mpeg")


@app.get("/health")
def health():
    return {"status": "ok", **llm_status(), **tts_status()}
