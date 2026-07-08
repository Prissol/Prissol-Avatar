import type {
  AICommandResponse,
  AIHealthResponse,
  AssistantLanguage,
  CartItem,
  CheckoutResponse,
  MenuResponse,
} from "@/types";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8091";

const DEFAULT_TIMEOUT_MS = 12_000;

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  try {
    const response = await fetch(path, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status} ${response.statusText}`);
    }

    return response.json() as Promise<T>;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchMenu(): Promise<MenuResponse> {
  const data = await request<MenuResponse>("/api/menu");
  if (!Array.isArray(data?.categories) || data.categories.length === 0) {
    throw new Error("Menu response was empty");
  }
  return data;
}

export async function checkout(cart: CartItem[]): Promise<CheckoutResponse> {
  return request<CheckoutResponse>("/api/checkout", {
    method: "POST",
    body: JSON.stringify({ cart }),
  });
}

export async function sendAICommand(
  message: string,
  cart: CartItem[],
  sessionId?: string,
  language?: AssistantLanguage
): Promise<AICommandResponse> {
  return request<AICommandResponse>("/api/ai", {
    method: "POST",
    body: JSON.stringify({ message, cart, session_id: sessionId, language }),
  });
}

export async function fetchAIHealth(): Promise<AIHealthResponse> {
  return request<AIHealthResponse>("/api/health");
}
