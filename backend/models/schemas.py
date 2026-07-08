from pydantic import BaseModel, Field


class CartItem(BaseModel):
    id: str
    name: str
    price: float
    quantity: int = Field(ge=1)
    category: str
    size: str | None = None


class CheckoutRequest(BaseModel):
    cart: list[CartItem]


class Suggestion(BaseModel):
    id: str
    name: str
    description: str
    price: float
    image: str
    category: str
    reason: str


class CheckoutResponse(BaseModel):
    suggestions: list[Suggestion]


class AICommandRequest(BaseModel):
    message: str
    cart: list[CartItem] = []
    session_id: str | None = None
    language: str | None = None


class AICommandResponse(BaseModel):
    reply: str
    action: dict | None = None
    source: str = "rules"  # "openai" | "rules"
    memory: dict | None = None


class SpeakRequest(BaseModel):
    text: str
    language: str | None = None
    voice_gender: str | None = None  # "girl" | "boy"
