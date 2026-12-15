import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, SessionPayload } from "@/lib/auth";

export const AI_SERVICE_BASE_URL =
  process.env.AI_SERVICE_URL || "http://127.0.0.1:8000";

const INTERNAL_SERVICE_KEY =
  process.env.SIPIP_INTERNAL_KEY || "sipip-internal-dev-2026";

export async function requireOfficerAuth(req: NextRequest): Promise<
  | { user: SessionPayload; error?: never }
  | { user?: never; error: NextResponse }
> {
  return authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
}

export function buildServiceHeaders(
  user: SessionPayload,
  extraHeaders: Record<string, string> = {}
): Record<string, string> {
  return {
    "x-sipip-internal-key": INTERNAL_SERVICE_KEY,
    "x-sipip-officer-id": user.userId,
    "x-sipip-officer-name": user.name || user.email,
    "x-sipip-officer-role": user.role,
    ...extraHeaders,
  };
}

export async function proxyJsonToBackend(
  path: string,
  user: SessionPayload,
  init: RequestInit = {}
): Promise<NextResponse> {
  const url = `${AI_SERVICE_BASE_URL}${path}`;
  const incomingHeaders = (init.headers || {}) as Record<string, string>;
  const hasJsonBody = typeof init.body === "string";

  try {
    const res = await fetch(url, {
      ...init,
      headers: buildServiceHeaders(user, {
        ...(hasJsonBody ? { "Content-Type": "application/json" } : {}),
        ...incomingHeaders,
      }),
      cache: "no-store",
    });

    const text = await res.text();
    let payload: unknown = null;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { error: text || "Unexpected response from evidence service" };
    }

    if (!res.ok) {
      const detail =
        (payload as { detail?: string; error?: string })?.detail ||
        (payload as { error?: string })?.error ||
        `Evidence backend error (${res.status})`;
      return NextResponse.json({ error: detail }, { status: res.status });
    }

    return NextResponse.json(payload, { status: res.status });
  } catch (error) {
    console.error(`[evidence-backend] Proxy error for ${path}:`, error);
    return NextResponse.json(
      {
        error:
          "FastAPI Evidence Service is unreachable. Start ai_service on port 8000 to access SQLite evidence records.",
      },
      { status: 503 }
    );
  }
}

