import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { createUser, getUserByEmail, logAudit } from "@/lib/db";
import { COOKIE_NAME, createSessionToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const phone = String(body.phone || "").trim();
    const station = String(body.station || "Sitabuldi (demo)").trim();

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Full name is required (at least 2 characters)." },
        { status: 400 }
      );
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "A valid email address is required." },
        { status: 400 }
      );
    }
    if (!password || password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const existing = await getUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Self-registration is strictly scoped to CITIZEN; officers/admins are provisioned by Admin.
    const newUser = await createUser({
      name,
      email,
      passwordHash,
      role: "CITIZEN",
      phone: phone || undefined,
      station,
    });

    await logAudit({
      actorId: newUser.id,
      actorName: newUser.name,
      actorRole: "CITIZEN",
      action: "USER_CREATED",
      targetType: "USER",
      targetId: newUser.id,
      targetLabel: `${newUser.name} (CITIZEN self-registered)`,
      details: { email: newUser.email, station: newUser.station, selfRegistered: true },
    });

    const token = await createSessionToken(newUser);
    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
          role: newUser.role,
          station: newUser.station,
        },
        token,
      },
      { status: 201 }
    );

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      sameSite: "lax",
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch (error: any) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Registration failed. Please try again." },
      { status: 500 }
    );
  }
}

