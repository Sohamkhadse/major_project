import { NextRequest } from "next/server";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ evidenceId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { evidenceId } = await params;
  return proxyJsonToBackend(
    `/api/v1/cctv/recordings/${encodeURIComponent(evidenceId)}/analyze`,
    auth.user,
    { method: "POST" }
  );
}

