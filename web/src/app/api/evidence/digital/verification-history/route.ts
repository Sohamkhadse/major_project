import { NextRequest } from "next/server";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function GET(req: NextRequest) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const qs = new URLSearchParams();
  if (searchParams.get("evidence_id")) qs.set("evidence_id", searchParams.get("evidence_id")!);
  if (searchParams.get("limit")) qs.set("limit", searchParams.get("limit")!);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  return proxyJsonToBackend(
    `/api/v1/evidence/verification-history${suffix}`,
    auth.user,
    { method: "GET" }
  );
}

