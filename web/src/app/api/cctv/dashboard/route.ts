import { NextRequest } from "next/server";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function GET(req: NextRequest) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;
  return proxyJsonToBackend("/api/v1/cctv/dashboard", auth.user, { method: "GET" });
}

