import json
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from models.schemas import (
    AICommandRequest,
    AICommandResponse,
    CheckoutRequest,
    CheckoutResponse,
)
from services.ai_assistant import process_command
from services.checkout_ai import generate_suggestions
from services.llm_assistant import llm_status

MENU_PATH = Path(__file__).resolve().parent / "data" / "menu.json"

load_dotenv(Path(__file__).resolve().parent / ".env")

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
    result = process_command(request.message, request.cart, request.session_id)
    return AICommandResponse(
        reply=result["reply"],
        action=result["action"],
        source=result.get("source", "rules"),
        memory=result.get("memory"),
    )


@app.get("/health")
def health():
    return {"status": "ok", **llm_status()}
