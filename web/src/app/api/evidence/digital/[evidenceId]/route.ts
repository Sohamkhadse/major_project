import { NextRequest } from "next/server";
import { logAudit } from "@/lib/db";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { evidenceId } = await params;
  return proxyJsonToBackend(
    `/api/v1/evidence/${encodeURIComponent(evidenceId)}`,
    auth.user,
    { method: "GET" }
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { evidenceId } = await params;
  const body = await req.text();
  const res = await proxyJsonToBackend(
    `/api/v1/evidence/${encodeURIComponent(evidenceId)}`,
    auth.user,
    { method: "PATCH", body }
  );

  if (res.ok) {
    try {
      const parsed = JSON.parse(body || "{}");
      await logAudit({
        actorId: auth.user.userId,
        actorName: auth.user.name || auth.user.email,
        actorRole: auth.user.role,
        action: "STATUS_UPDATED",
        targetType: "EVIDENCE",
        targetId: evidenceId,
        details: parsed,
      });
    } catch {
      // ignore audit error
    }
  }

  return res;
}

