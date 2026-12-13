import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { getAuditLogs } from "@/lib/db";

export async function GET(req: NextRequest) {
  // Only INVESTIGATOR and ADMIN can inspect audit logs
  const auth = await authenticateRequest(req, ["INVESTIGATOR", "ADMIN"]);
  if (auth.error) return auth.error;

  const { searchParams } = new URL(req.url);
  const targetType = searchParams.get("targetType") || undefined;
  const targetId = searchParams.get("targetId") || undefined;
  const limit = parseInt(searchParams.get("limit") || "100", 10);

  const logs = await getAuditLogs({
    targetType,
    targetId,
    limit,
  });

  return NextResponse.json({ auditLogs: logs });
}
