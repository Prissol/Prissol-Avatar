import { NextResponse } from "next/server";

import { getBackendUrl } from "@/lib/backend-url";

const API_BASE = getBackendUrl();

export async function GET() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(`${API_BASE}/menu`, {
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch menu from backend" },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return NextResponse.json(
      {
        error: timedOut
          ? `Backend timed out at ${API_BASE}. Check NEXT_PUBLIC_API_URL and ensure the server is running.`
          : `Backend unavailable at ${API_BASE}. Start the server with: .\\scripts\\start-backend.ps1`,
      },
      { status: 503 }
    );
  } finally {
    clearTimeout(timeout);
  }
}
