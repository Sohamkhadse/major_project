import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest } from "@/lib/auth";
import { processRoleAwareChat } from "@/lib/chat-engine";

export async function POST(req: NextRequest) {
  const auth = await authenticateRequest(req);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { message, history } = body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const safeHistory = Array.isArray(history)
      ? history
          .filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
          .slice(-8)
      : [];

    const result = await processRoleAwareChat({
      message: message.trim(),
      history: safeHistory,
      user: {
        userId: auth.user.userId,
        name: auth.user.name,
        role: auth.user.role,
        station: auth.user.station,
      },
    });

    return NextResponse.json({
      ...result,
      role: auth.user.role,
    });
  } catch (error: any) {
    console.error("Chat endpoint error:", error);
    return NextResponse.json({ error: "Chatbot failed to process request" }, { status: 500 });
  }
}

