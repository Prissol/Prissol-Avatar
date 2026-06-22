import { NextResponse } from "next/server";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8091";

export async function GET() {
  try {
    const response = await fetch(`${API_BASE}/menu`, { cache: "no-store" });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch menu from backend" },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { error: "Backend unavailable. Start the server with: .\\scripts\\start-backend.ps1" },
      { status: 503 }
    );
  }
}
