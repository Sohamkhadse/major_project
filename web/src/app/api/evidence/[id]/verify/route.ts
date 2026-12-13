import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { verifyEvidenceIntegrity } from "@/lib/db";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const { id } = await params;
    const verification = await verifyEvidenceIntegrity({
      evidenceId: id,
      actor: {
        id: auth.user.userId,
        name: auth.user.name,
        role: auth.user.role,
      },
    });

    return NextResponse.json(verification);
  } catch (error: any) {
    console.error("Evidence integrity verification error:", error);
    const status = error.message?.includes("not found") ? 404 : 500;
    return NextResponse.json(
      { error: error.message || "Failed to verify evidence integrity" },
      { status }
    );
  }
}

