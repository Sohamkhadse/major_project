import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { findPotentialDuplicates } from "@/lib/db";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { rawText, incidentType, location, excludeComplaintId, limit } = body;

    if (!rawText || rawText.trim().length < 10) {
      return NextResponse.json({ matches: [] });
    }

    // Strict RBAC privacy: Citizens can ONLY detect duplicates against their OWN submitted complaints.
    // Investigators and Admins can check across all station complaints.
    const citizenScope = auth.user.role === "CITIZEN" ? auth.user.userId : undefined;

    const matches = await findPotentialDuplicates({
      rawText: rawText.trim(),
      incidentType,
      location,
      citizenId: citizenScope,
      excludeComplaintId,
      limit: Math.min(limit || 4, 8),
    });

    return NextResponse.json({
      matches,
      scope: citizenScope ? "OWN_COMPLAINTS" : "ALL_STATIONS",
    });
  } catch (error: any) {
    console.error("Duplicate check error:", error);
    return NextResponse.json({ error: "Failed to check similar/duplicate complaints" }, { status: 500 });
  }
}

