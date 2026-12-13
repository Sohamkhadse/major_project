import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { searchCctvDetections } from "@/lib/db";

export async function GET(req: NextRequest) {
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") || undefined;
  const station = searchParams.get("station") || undefined;
  const cameraId = searchParams.get("cameraId") || undefined;
  const label = searchParams.get("label") || undefined;
  const verificationStatus = searchParams.get("verificationStatus") || undefined;
  const caseId = searchParams.get("caseId") || undefined;

  const detections = await searchCctvDetections({
    q,
    station,
    cameraId,
    label,
    verificationStatus,
    caseId,
  });

  return NextResponse.json({ detections });
}

