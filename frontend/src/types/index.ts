export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: CategoryId;
  sales_count?: number;
}

export type CategoryId = "pizzas" | "sides" | "drinks" | "desserts";

export interface MenuCategory {
  id: CategoryId;
  name: string;
  items: MenuItem[];
}

export interface MenuResponse {
  categories: MenuCategory[];
}

export interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  category: CategoryId;
  image?: string;
  size?: "small" | "medium" | "large";
}

export interface Suggestion {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string;
  category: CategoryId;
  reason: string;
}

export interface CheckoutResponse {
  suggestions: Suggestion[];
}

export interface CartTotals {
  subtotal: number;
  tax: number;
  grandTotal: number;
}

export type AIAction =
  | { type: "show_category"; category: CategoryId }
  | { type: "add_to_cart"; item: MenuItem; quantity: number; size?: CartItem["size"] }
  | {
      type: "add_multiple_to_cart";
      items: Array<{ item: MenuItem; quantity: number; size?: CartItem["size"] }>;
    }
  | { type: "remove_from_cart"; item_id: string }
  | { type: "set_cart_quantity"; item_id: string; quantity: number }
  | { type: "stop_speaking" }
  | { type: "checkout" };

export interface AICommandResponse {
  reply: string;
  action: AIAction | null;
  source?: "openai" | "ollama" | "groq" | "rules";
  memory?: Record<string, unknown> | null;
}

export type LLMProvider = "openai" | "ollama" | "groq" | "rules";

export type AssistantLanguage = "en" | "ur_roman" | "ur_script";

export interface AIHealthResponse {
  status: string;
  llm_enabled: boolean;
  llm_provider: LLMProvider | null;
  llm_model: string | null;
  ai_engine: LLMProvider;
  fallback_engine: "rules";
}

export interface ChatMessage {
  role: "user" | "ai";
  text: string;
}
