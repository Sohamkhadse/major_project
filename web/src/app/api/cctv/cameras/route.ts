import { NextRequest } from "next/server";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function GET(req: NextRequest) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const qs = new URLSearchParams();
  if (searchParams.get("search")) qs.set("search", searchParams.get("search")!);
  if (searchParams.get("status")) qs.set("status", searchParams.get("status")!);

  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return proxyJsonToBackend(`/api/v1/cctv/cameras${suffix}`, auth.user, { method: "GET" });
}

export async function POST(req: NextRequest) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const body = await req.text();
  return proxyJsonToBackend("/api/v1/cctv/cameras", auth.user, {
    method: "POST",
    body,
  });
}

