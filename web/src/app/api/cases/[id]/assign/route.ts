import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { assignCase } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Only ADMIN can assign or reassign cases to investigators
  const auth = await authenticateRequest(req, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { id } = await params;
    const body = await req.json();
    const { assignedToId } = body;

    if (!assignedToId) {
      return NextResponse.json({ error: "assignedToId is required" }, { status: 400 });
    }

    const updatedCase = await assignCase({
      caseId: id,
      assignedToId,
      actor: {
        id: auth.user.userId,
        name: auth.user.name,
        role: auth.user.role,
      },
    });

    return NextResponse.json({ case: updatedCase });
  } catch (error: any) {
    console.error("Case assignment error:", error);
    return NextResponse.json({ error: error.message || "Failed to assign case" }, { status: 500 });
  }
}
