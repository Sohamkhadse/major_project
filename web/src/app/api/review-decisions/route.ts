import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { saveReviewDecision } from "@/lib/db";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { complaintId, matchedComplaintId, decision, notes } = body;

    if (!complaintId || !matchedComplaintId) {
      return NextResponse.json(
        { error: "Both complaintId and matchedComplaintId are required" },
        { status: 400 }
      );
    }
    if (decision !== "CONFIRMED" && decision !== "REJECTED") {
      return NextResponse.json(
        { error: "Decision must be 'CONFIRMED' or 'REJECTED'" },
        { status: 400 }
      );
    }

    const reviewDecision = await saveReviewDecision({
      complaintId,
      matchedComplaintId,
      decision,
      reviewerId: auth.user.userId,
      reviewerName: auth.user.name,
      reviewerRole: auth.user.role,
      notes,
    });

    return NextResponse.json({ reviewDecision });
  } catch (error: any) {
    console.error("Review decision error:", error);
    return NextResponse.json({ error: "Failed to record review decision" }, { status: 500 });
  }
}
