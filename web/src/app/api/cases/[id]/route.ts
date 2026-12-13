import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import {
  getCaseById,
  getComplaintById,
  getEvidenceByCaseId,
  getSimilarComplaints,
  getAuditLogs,
  getCaseLinksAndTimeline,
  listUsers,
} from "@/lib/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  const { id } = await params;
  const kase = await getCaseById(id);

  if (!kase) {
    return NextResponse.json({ error: "Case not found" }, { status: 404 });
  }

  const complaint = await getComplaintById(kase.complaintId);
  const evidence = await getEvidenceByCaseId(kase.id);
  const similarComplaints = await getSimilarComplaints(kase.complaintId, 5);
  const auditLogs = await getAuditLogs({ targetId: kase.id });
  const caseLinksAndTimeline = await getCaseLinksAndTimeline(kase.id);
  const allUsers = await listUsers();
  const investigators = allUsers
    .filter((u) => u.role === "INVESTIGATOR" || u.role === "ADMIN")
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      badgeNumber: u.badgeNumber,
      station: u.station,
    }));

  return NextResponse.json({
    case: kase,
    complaint,
    evidence,
    similarComplaints,
    auditLogs,
    timeline: caseLinksAndTimeline.timeline,
    linkedNodes: caseLinksAndTimeline.linkedNodes,
    cctvLeads: caseLinksAndTimeline.cctvLeads,
    investigators,
  });
}
