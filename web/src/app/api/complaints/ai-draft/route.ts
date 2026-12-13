import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { extractComplaintDraft } from "@/lib/ai-client";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  try {
    const { rawText } = await req.json();
    if (!rawText || !rawText.trim()) {
      return NextResponse.json({ error: "rawText is required" }, { status: 400 });
    }

    const draft = await extractComplaintDraft(rawText.trim());
    return NextResponse.json({ draft });
  } catch (error: any) {
    console.error("AI Draft Extraction error:", error);
    return NextResponse.json({ error: "Failed to generate AI draft" }, { status: 500 });
  }
}
