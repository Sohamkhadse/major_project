import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getComplaintById, getSimilarComplaints, getCaseByComplaintId } from "@/lib/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  const { id } = await params;
  const complaint = await getComplaintById(id);

  if (!complaint) {
    return NextResponse.json({ error: "Complaint not found" }, { status: 404 });
  }

  // Citizens can only view their own complaint
  if (auth.user.role === "CITIZEN" && complaint.citizenId !== auth.user.userId) {
    return NextResponse.json(
      { error: "Forbidden: You do not have permission to view this complaint" },
      { status: 403 }
    );
  }

  // Fetch similar complaints and related case if applicable
  const similar = await getSimilarComplaints(id, 5);
  const relatedCase = await getCaseByComplaintId(id);

  return NextResponse.json({
    complaint,
    similarComplaints: similar,
    case: relatedCase,
  });
}
