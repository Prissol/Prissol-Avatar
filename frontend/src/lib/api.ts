import type {
  AICommandResponse,
  AIHealthResponse,
  CartItem,
  CheckoutResponse,
  MenuResponse,
} from "@/types";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8091";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!response.ok) {
    throw new Error(`API error: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<T>;
}

export async function fetchMenu(): Promise<MenuResponse> {
  return request<MenuResponse>("/api/menu");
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
  sessionId?: string
): Promise<AICommandResponse> {
  return request<AICommandResponse>("/api/ai", {
    method: "POST",
    body: JSON.stringify({ message, cart, session_id: sessionId }),
  });
}

export async function fetchAIHealth(): Promise<AIHealthResponse> {
  return request<AIHealthResponse>("/api/health");
}
