import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { createComplaint, listCases, listComplaints, logAudit } from "@/lib/db";
import { getEmbedding } from "@/lib/ai-client";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const station = searchParams.get("station") || undefined;
  const status = searchParams.get("status") || undefined;
  const incidentType = searchParams.get("incidentType") || undefined;
  const search = searchParams.get("search") || undefined;

  // Enforce server-side role privacy: Citizens can ONLY view their own complaints
  let citizenFilter: string | undefined = undefined;
  if (auth.user.role === "CITIZEN") {
    citizenFilter = auth.user.userId;
  }

  const [complaints, allCases] = await Promise.all([
    listComplaints({
      citizenId: citizenFilter,
      station,
      status,
      incidentType,
      search,
    }),
    listCases(),
  ]);

  const caseById = new Map(allCases.map((k) => [k.id, k]));
  const enrichedComplaints = complaints.map((c) => {
    const linked = c.caseId ? caseById.get(c.caseId) : undefined;
    if (!linked) return c;
    return {
      ...c,
      linkedCaseNumber: linked.caseNumber,
      linkedCaseStatus: linked.status,
      linkedCaseResolutionNote: linked.resolutionNote,
      linkedCaseSolvedAt: linked.solvedAt,
      linkedCaseSolvedByName: linked.solvedByName,
    };
  });

  return NextResponse.json({ complaints: enrichedComplaints });
}

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const {
      complainantName,
      complainantPhone,
      station,
      incidentType,
      incidentDatetime,
      location,
      rawDescription,
      aiDraftStructured,
      finalStructured,
    } = body;

    // Server-side validation
    if (!rawDescription || rawDescription.trim().length < 10) {
      return NextResponse.json(
        { error: "Description must be at least 10 characters long" },
        { status: 400 }
      );
    }
    if (!location || !location.trim()) {
      return NextResponse.json({ error: "Incident location is required" }, { status: 400 });
    }
    if (!station || !station.trim()) {
      return NextResponse.json({ error: "Police station jurisdiction is required" }, { status: 400 });
    }
    if (!incidentType) {
      return NextResponse.json({ error: "Incident type is required" }, { status: 400 });
    }

    // Generate embedding via AI microservice
    const embeddingText = `${incidentType} ${location} ${rawDescription}`;
    const embedding = await getEmbedding(embeddingText);

    // Save complaint with separate AI draft and confirmed human record
    const newComplaint = await createComplaint(
      {
        citizenId: auth.user.userId,
        complainantName: complainantName || auth.user.name,
        complainantPhone: complainantPhone || "9823000000",
        station: station.trim(),
        incidentType,
        incidentDatetime: incidentDatetime || new Date().toISOString(),
        location: location.trim(),
        rawDescription: rawDescription.trim(),
        aiDraftStructured: aiDraftStructured || undefined,
        finalStructured: finalStructured || {
          incident_type: incidentType,
          incident_datetime: incidentDatetime || new Date().toISOString(),
          location: location.trim(),
          persons_involved: ["Unidentified"],
          items_stolen_or_damaged: ["Personal belongings"],
          modus_operandi: "Complainant verified",
          missing_fields: [],
          is_ai_draft: false,
          ai_model_used: "Human Confirmed",
        },
        status: "SUBMITTED",
      },
      embedding || undefined
    );

    // Audit Log
    await logAudit({
      actorId: auth.user.userId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: "COMPLAINT_CREATED",
      targetType: "COMPLAINT",
      targetId: newComplaint.id,
      targetLabel: newComplaint.complaintNumber,
      details: {
        station: newComplaint.station,
        incidentType: newComplaint.incidentType,
        location: newComplaint.location,
      },
    });

    return NextResponse.json({ complaint: newComplaint }, { status: 201 });
  } catch (error: any) {
    console.error("Complaint creation error:", error);
    return NextResponse.json({ error: "Failed to create complaint" }, { status: 500 });
  }
}
