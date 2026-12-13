/**
 * SIPIP Authentication & Authorization Module
 * Server-enforced role verification using signed JWT session tokens.
 * Roles: CITIZEN, INVESTIGATOR, ADMIN
 */

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { User, UserRole } from "./types";
import { getUserById } from "./db";

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "sipip-super-secure-academic-demo-secret-2026-key-!@"
);

export const COOKIE_NAME = "sipip_session";

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  badgeNumber?: string;
  station?: string;
}

export async function createSessionToken(user: User): Promise<string> {
  return await new SignJWT({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    badgeNumber: user.badgeNumber,
    station: user.station,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(JWT_SECRET);
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as unknown as SessionPayload;
  } catch (err) {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function authenticateRequest(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<
  | { user: SessionPayload; error?: undefined }
  | { user?: undefined; error: NextResponse }
> {
  // Check cookie first, then Bearer Authorization header
  let token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7);
    }
  }

  if (!token) {
    return {
      error: NextResponse.json(
        { error: "Authentication required", code: "UNAUTHENTICATED" },
        { status: 401 }
      ),
    };
  }

  const payload = await verifySessionToken(token);
  if (!payload) {
    return {
      error: NextResponse.json(
        { error: "Invalid or expired session", code: "INVALID_SESSION" },
        { status: 401 }
      ),
    };
  }

  if (allowedRoles && allowedRoles.length > 0) {
    if (!allowedRoles.includes(payload.role)) {
      return {
        error: NextResponse.json(
          {
            error: `Forbidden: role '${payload.role}' does not have permission for this resource`,
            code: "FORBIDDEN",
            requiredRoles: allowedRoles,
            userRole: payload.role,
          },
          { status: 403 }
        ),
      };
    }
  }

  return { user: payload };
}
