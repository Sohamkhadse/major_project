import { NextRequest } from "next/server";
import { proxyJsonToBackend, requireOfficerAuth } from "@/lib/evidence-backend";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ cameraId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { cameraId } = await params;
  const body = await req.text();
  return proxyJsonToBackend(
    `/api/v1/cctv/cameras/${encodeURIComponent(cameraId)}`,
    auth.user,
    {
      method: "PATCH",
      body,
    }
  );
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ cameraId: string }> }
) {
  const auth = await requireOfficerAuth(req);
  if (auth.error) return auth.error;

  const { cameraId } = await params;
  return proxyJsonToBackend(
    `/api/v1/cctv/cameras/${encodeURIComponent(cameraId)}`,
    auth.user,
    {
      method: "DELETE",
    }
  );
}

