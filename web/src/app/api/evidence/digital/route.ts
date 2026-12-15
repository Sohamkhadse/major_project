import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/db";
import {
  AI_SERVICE_BASE_URL,
  buildServiceHeaders,
  proxyJsonToBackend,
  requireOfficerAuth,
} from "@/lib/evidence-backend";

export async function GET(req: NextRequest) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const qs = new URLSearchParams();
  for (const key of ["q", "status", "source_type", "case_id"]) {
    const val = searchParams.get(key);
    if (val) qs.set(key, val);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return proxyJsonToBackend(`/api/v1/evidence${suffix}`, auth.user, {
    method: "GET",
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  try {
    const formData = await req.formData();
    const res = await fetch(`${AI_SERVICE_BASE_URL}/api/v1/evidence`, {
      method: "POST",
      headers: buildServiceHeaders(auth.user),
      body: formData,
      cache: "no-store",
    });

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: payload.detail || payload.error || "Digital evidence upload failed" },
        { status: res.status }
      );
    }

    const ev = payload.evidence;
    if (ev?.evidence_id) {
      await logAudit({
        actorId: auth.user.userId,
        actorName: auth.user.name || auth.user.email,
        actorRole: auth.user.role,
        action: "EVIDENCE_UPLOADED",
        targetType: "EVIDENCE",
        targetId: ev.evidence_id,
        targetLabel: ev.file_name,
        details: {
          case_id: ev.case_id || null,
          sha256_hash: ev.sha256_hash,
        },
      });
    }

    return NextResponse.json(payload, { status: res.status });
  } catch (error) {
    console.error("[api/evidence/digital] Upload proxy error:", error);
    return NextResponse.json(
      {
        error:
          "FastAPI Evidence Service is unreachable. Start ai_service on port 8000 before uploading evidence.",
      },
      { status: 503 }
    );
  }
}

