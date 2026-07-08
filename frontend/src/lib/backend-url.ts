const RAILWAY_BACKEND = "https://prissol-kiosk-api-production.up.railway.app";

/** Resolve FastAPI backend URL for local dev, Vercel production, or explicit env override. */
export function getBackendUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");

  if (process.env.VERCEL === "1") return RAILWAY_BACKEND;

  if (typeof window !== "undefined" && window.location.hostname.endsWith("vercel.app")) {
    return RAILWAY_BACKEND;
  }

  return "http://localhost:8091";
}

export const API_BASE = getBackendUrl();
