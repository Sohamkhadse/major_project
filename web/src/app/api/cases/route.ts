import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { listCases, createCaseFromComplaint } from "@/lib/db";

export async function GET(req: NextRequest) {
  // Only INVESTIGATOR and ADMIN can list cases
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;
  const priority = searchParams.get("priority") || undefined;
  const station = searchParams.get("station") || undefined;
  const search = searchParams.get("search") || undefined;

  const cases = await listCases({
    status,
    priority,
    station,
    search,
  });

  return NextResponse.json({ cases });
}

export async function POST(req: NextRequest) {
  // Only INVESTIGATOR and ADMIN can turn a complaint into a case
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { complaintId, priority, summary, assignedToId } = body;

    if (!complaintId) {
      return NextResponse.json({ error: "complaintId is required" }, { status: 400 });
    }
    if (!summary || summary.trim().length < 5) {
      return NextResponse.json(
        { error: "Case summary must be at least 5 characters long" },
        { status: 400 }
      );
    }

    if (assignedToId && auth.user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only ADMIN officers can assign cases to investigators" },
        { status: 403 }
      );
    }

    const newCase = await createCaseFromComplaint({
      complaintId,
      assignedToId: auth.user.role === "ADMIN" ? assignedToId || undefined : undefined,
      priority: priority || "MEDIUM",
      summary: summary.trim(),
      actor: {
        id: auth.user.userId,
        name: auth.user.name,
        role: auth.user.role,
      },
    });

    return NextResponse.json({ case: newCase }, { status: 201 });
  } catch (error: any) {
    console.error("Case creation error:", error);
    return NextResponse.json({ error: error.message || "Failed to create case" }, { status: 500 });
  }
}
