import { NextResponse } from "next/server";

import { getBackendUrl } from "@/lib/backend-url";

const API_BASE = getBackendUrl();

export async function GET() {
  try {
    const response = await fetch(`${API_BASE}/health`, { cache: "no-store" });

    if (!response.ok) {
      return NextResponse.json({ error: "Health check failed" }, { status: response.status });
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "Backend unavailable" }, { status: 503 });
  }
}
