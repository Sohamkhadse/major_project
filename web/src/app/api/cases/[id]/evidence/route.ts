import { NextRequest, NextResponse } from "next/server";
import { getCaseById, logAudit } from "@/lib/db";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  const kase = await getCaseById(id);
  if (!kase) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  return proxyJsonToBackend(
    `/api/v1/evidence?case_id=${encodeURIComponent(id)}`,
    auth.user,
    { method: "GET" }
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  const kase = await getCaseById(id);
  if (!kase) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const evidenceId = String(body.evidence_id || "").trim();
  if (!evidenceId) {
    return NextResponse.json({ error: "evidence_id is required" }, { status: 400 });
  }

  const res = await proxyJsonToBackend(
    `/api/v1/cases/${encodeURIComponent(id)}/evidence`,
    auth.user,
    {
      method: "POST",
      body: JSON.stringify({
        evidence_id: evidenceId,
        case_number: kase.caseNumber,
        notes: body.notes || "",
      }),
    }
  );

  if (res.ok) {
    await logAudit({
      actorId: auth.user.userId,
      actorName: auth.user.name || auth.user.email,
      actorRole: auth.user.role,
      action: "EVIDENCE_UPLOADED",
      targetType: "CASE",
      targetId: id,
      targetLabel: kase.caseNumber,
      details: {
        attached_evidence_id: evidenceId,
        notes: body.notes || "",
      },
    });
  }

  return res;
}

