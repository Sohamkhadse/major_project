import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { verifyCctvLead } from "@/lib/db";
import { CctvVerificationStatus } from "@/lib/types";

const VALID_DECISIONS: CctvVerificationStatus[] = ["VERIFIED_LEAD", "DISMISSED", "PENDING_REVIEW"];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { id } = await params;
    const body = await req.json();
    const { verificationStatus, notes, caseId } = body;

    if (!verificationStatus || !VALID_DECISIONS.includes(verificationStatus)) {
      return NextResponse.json({ error: "Invalid verificationStatus" }, { status: 400 });
    }

    const updated = await verifyCctvLead({
      detectionId: id,
      verificationStatus,
      notes,
      caseId,
      actor: {
        id: auth.user.userId,
        name: auth.user.name,
        role: auth.user.role,
      },
    });

    return NextResponse.json({ detection: updated });
  } catch (error: any) {
    console.error("CCTV verification error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to verify CCTV lead" },
      { status: error.message?.includes("not found") ? 404 : 500 }
    );
  }
}

