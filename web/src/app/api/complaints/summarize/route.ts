import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getComplaintById, logAudit } from "@/lib/db";
import { summarizeComplaint } from "@/lib/ai-client";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { complaintId, rawText, structured } = body;

    let textToSummarize = rawText;
    let structuredCtx = structured;
    let targetLabel = "Ad-hoc Briefing";
    let targetId = complaintId || "adhoc";

    if (complaintId) {
      const complaint = await getComplaintById(complaintId);
      if (!complaint) {
        return NextResponse.json({ error: "Complaint not found" }, { status: 404 });
      }
      if (auth.user.role === "CITIZEN" && complaint.citizenId !== auth.user.userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      textToSummarize = complaint.rawDescription;
      structuredCtx = complaint.finalStructured || complaint.aiDraftStructured;
      targetLabel = complaint.complaintNumber;
    }

    if (!textToSummarize || textToSummarize.trim().length < 10) {
      return NextResponse.json(
        { error: "Complaint narrative must be at least 10 characters" },
        { status: 400 }
      );
    }

    const summary = await summarizeComplaint(textToSummarize, structuredCtx);

    await logAudit({
      actorId: auth.user.userId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: "AI_SUMMARY_GENERATED",
      targetType: "COMPLAINT",
      targetId,
      targetLabel,
      details: {
        modelUsed: summary.modelUsed,
        headline: summary.headline,
      },
    });

    return NextResponse.json({ summary });
  } catch (error: any) {
    console.error("Complaint summarize error:", error);
    return NextResponse.json({ error: "Failed to generate complaint summary" }, { status: 500 });
  }
}

