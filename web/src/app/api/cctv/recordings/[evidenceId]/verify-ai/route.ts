import { NextRequest, NextResponse } from "next/server";
import { logAudit } from "@/lib/db";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { evidenceId } = await params;
  const body = await req.text();
  const response = await proxyJsonToBackend(
    `/api/v1/cctv/recordings/${encodeURIComponent(evidenceId)}/verify-ai`,
    auth.user,
    { method: "PATCH", body }
  );

  if (response.ok) {
    try {
      const parsed = JSON.parse(body || "{}");
      await logAudit({
        actorId: auth.user.userId,
        actorName: auth.user.name || auth.user.email,
        actorRole: auth.user.role,
        action: "CCTV_LEAD_VERIFIED",
        targetType: "CCTV",
        targetId: evidenceId,
        details: { decision: parsed.decision || "VERIFIED" },
      });
    } catch {
      // ignore audit serialization error
    }
  }

  return response;
}

