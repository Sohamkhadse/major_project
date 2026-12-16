import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { listComplaints, listCases, listCctvDetections } from "@/lib/db";
import { buildCrimeHeatmap } from "@/lib/crime-geo";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req, ["CITIZEN", "INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const incidentType = searchParams.get("incidentType") || "ALL";

  const [complaints, cases, cctvDetections] = await Promise.all([
    listComplaints(),
    listCases(),
    listCctvDetections(),
  ]);

  const heatmap = buildCrimeHeatmap({
    complaints,
    cases,
    cctvDetections,
    incidentTypeFilter: incidentType,
  });

  if (auth.user.role === "CITIZEN") {
    return NextResponse.json({
      totalComplaints: heatmap.totalComplaints,
      totalCases: 0,
      topStation: heatmap.topStation,
      topZone: heatmap.topZone
        ? { ...heatmap.topZone, recentComplaints: [] }
        : null,
      hotspots: heatmap.hotspots.map((z) => ({
        ...z,
        activeCases: 0,
        recentComplaints: [],
      })),
      stations: heatmap.stations.map((s) => ({
        ...s,
        activeCases: 0,
      })),
      cameraPins: [],
    });
  }

  return NextResponse.json(heatmap);
}
