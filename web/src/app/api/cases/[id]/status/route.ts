import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { updateCaseStatus } from "@/lib/db";
import { CaseStatus } from "@/lib/types";

const VALID_STATUSES: CaseStatus[] = [
  "REGISTERED",
  "UNDER_INVESTIGATION",
  "EVIDENCE_COLLECTED",
  "CHARGESHEET_FILED",
  "SOLVED",
  "CLOSED",
];

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { id } = await params;
    const body = await req.json();
    const { status, resolutionNote } = body;

    if (!status || !VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}` },
        { status: 400 }
      );
    }

    const updatedCase = await updateCaseStatus({
      caseId: id,
      status,
      resolutionNote: typeof resolutionNote === "string" ? resolutionNote : undefined,
      actor: {
        id: auth.user.userId,
        name: auth.user.name,
        role: auth.user.role,
      },
    });

    return NextResponse.json({ case: updatedCase });
  } catch (error: any) {
    console.error("Status update error:", error);
    return NextResponse.json({ error: error.message || "Failed to update status" }, { status: 500 });
  }
}
