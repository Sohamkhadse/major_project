import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/db";
import {
  AI_SERVICE_BASE_URL,
  buildServiceHeaders,
  requireOfficerAuth,
} from "@/lib/evidence-backend";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { evidenceId } = await params;
  try {
    const res = await fetch(
      `${AI_SERVICE_BASE_URL}/api/v1/evidence/${encodeURIComponent(evidenceId)}/verify`,
      {
        method: "POST",
        headers: buildServiceHeaders(auth.user),
        cache: "no-store",
      }
    );

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { error: payload.detail || payload.error || "SHA-256 verification failed" },
        { status: res.status }
      );
    }

    await logAudit({
      actorId: auth.user.userId,
      actorName: auth.user.name || auth.user.email,
      actorRole: auth.user.role,
      action: "EVIDENCE_VERIFIED",
      targetType: "EVIDENCE",
      targetId: evidenceId,
      targetLabel: payload.file_name || evidenceId,
      details: {
        result: payload.result,
        original_hash: payload.original_hash,
        calculated_hash: payload.calculated_hash,
        verification_datetime: payload.verification_datetime,
      },
    });

    return NextResponse.json(payload, { status: res.status });
  } catch (error) {
    console.error("[api/evidence/digital/verify] Error:", error);
    return NextResponse.json(
      {
        error:
          "FastAPI Evidence Service is unreachable. Start ai_service on port 8000 to verify SHA-256 hashes.",
      },
      { status: 503 }
    );
  }
}

