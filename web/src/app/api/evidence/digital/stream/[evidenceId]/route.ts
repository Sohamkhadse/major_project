import { NextRequest, NextResponse } from "next/server";
import {
  AI_SERVICE_BASE_URL,
  buildServiceHeaders,
  requireOfficerAuth,
} from "@/lib/evidence-backend";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { evidenceId } = await params;
  const rangeHeader = req.headers.get("range");

  try {
    const upstream = await fetch(
      `${AI_SERVICE_BASE_URL}/api/v1/files/${encodeURIComponent(evidenceId)}`,
      {
        method: "GET",
        headers: buildServiceHeaders(
          auth.user,
          rangeHeader ? { Range: rangeHeader } : {}
        ),
        cache: "no-store",
      }
    );

    if (!upstream.ok && upstream.status !== 206) {
      const payload = await upstream.json().catch(() => ({}));
      return NextResponse.json(
        { error: payload.detail || "Unable to stream evidence file" },
        { status: upstream.status }
      );
    }

    const headers = new Headers();
    for (const h of [
      "content-type",
      "content-length",
      "content-range",
      "accept-ranges",
      "content-disposition",
    ]) {
      const val = upstream.headers.get(h);
      if (val) headers.set(h, val);
    }
    headers.set("Cache-Control", "private, no-store");

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch (error) {
    console.error("[api/evidence/digital/stream] Error:", error);
    return NextResponse.json(
      { error: "FastAPI Evidence Service unreachable" },
      { status: 503 }
    );
  }
}

