import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { authenticateRequest } from "@/lib/auth";
import { listUsers, createUser, logAudit } from "@/lib/db";

export async function GET(req: NextRequest) {
  // Only ADMIN can access user management
  const auth = await authenticateRequest(req, ["ADMIN"]);
  if (auth.error) return auth.error;

  const users = await listUsers();
  // Strip sensitive password hash before returning
  const sanitized = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    badgeNumber: u.badgeNumber,
    station: u.station,
    phone: u.phone,
    createdAt: u.createdAt,
  }));

  return NextResponse.json({ users: sanitized });
}

export async function POST(req: NextRequest) {
  // Only ADMIN can create/assign users and roles
  const auth = await authenticateRequest(req, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const body = await req.json();
    const { name, email, password, role, badgeNumber, station, phone } = body;

    if (!name || !email || !password || !role) {
      return NextResponse.json(
        { error: "Name, email, password, and role are required" },
        { status: 400 }
      );
    }

    if (!["CITIZEN", "INVESTIGATOR", "ADMIN"].includes(role)) {
      return NextResponse.json({ error: "Invalid role specified" }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role,
      badgeNumber: badgeNumber ? badgeNumber.trim() : undefined,
      station: station ? station.trim() : undefined,
      phone: phone ? phone.trim() : undefined,
    });

    await logAudit({
      actorId: auth.user.userId,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      action: "USER_CREATED",
      targetType: "USER",
      targetId: newUser.id,
      targetLabel: `${newUser.name} (${newUser.role})`,
      details: { role: newUser.role, station: newUser.station, email: newUser.email },
    });

    return NextResponse.json(
      {
        user: {
          id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          role: newUser.role,
          badgeNumber: newUser.badgeNumber,
          station: newUser.station,
          phone: newUser.phone,
          createdAt: newUser.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("User creation error:", error);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}
