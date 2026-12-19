import crypto from "node:crypto";
import { promisify } from "node:util";
import type { NextResponse } from "next/server";
import type { Session, User } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { db } from "@/lib/db";

const scryptAsync = promisify(crypto.scrypt);

export const SESSION_COOKIE_NAME = "hf_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SCRYPT_KEY_LENGTH = 64;

export type AuthenticatedUser = Pick<
  User,
  | "id"
  | "name"
  | "phone"
  | "email"
  | "preferredLocale"
  | "isSuperAdmin"
  | "isActive"
  | "createdAt"
>;

export interface AuthContext {
  user: AuthenticatedUser;
  session: Session;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(
    password,
    salt,
    SCRYPT_KEY_LENGTH
  )) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }

  const [, salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, "hex");
  const actual = (await scryptAsync(password, salt, expected.length)) as Buffer;

  if (actual.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(actual, expected);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function normalizeIdentifier(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s()-]/g, "").trim();
}

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const trimmed = segment.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    if (key === name) {
      const value = trimmed.slice(eqIndex + 1).trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length > 0) {
      return bearer;
    }
  }

  return parseCookieValue(req.headers.get("cookie"), SESSION_COOKIE_NAME);
}

export async function createSession(
  userId: string,
  userAgent?: string | null
): Promise<{ token: string; session: Session }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const session = await db.session.create({
    data: {
      tokenHash,
      userId,
      expiresAt,
      userAgent: userAgent ? userAgent.slice(0, 255) : null,
    },
  });

  return { token, session };
}

export function setSessionCookie(
  response: NextResponse,
  token: string,
  expiresAt: Date
): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function requireAuth(req: Request): Promise<AuthContext> {
  const token = extractSessionToken(req);
  if (!token) {
    throw new ApiError(401, "UNAUTHORIZED", "Sign in required");
  }

  const tokenHash = hashSessionToken(token);
  const session = await db.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          preferredLocale: true,
          isSuperAdmin: true,
          isActive: true,
          deletedAt: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session || session.expiresAt <= new Date()) {
    if (session) {
      await db.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired");
  }

  if (!session.user.isActive || session.user.deletedAt !== null) {
    throw new ApiError(403, "ACCOUNT_DISABLED", "This account is inactive");
  }

  const { deletedAt: _deletedAt, ...safeUser } = session.user;
  void _deletedAt;

  return {
    user: safeUser,
    session: {
      id: session.id,
      tokenHash: session.tokenHash,
      userId: session.userId,
      expiresAt: session.expiresAt,
      userAgent: session.userAgent,
      createdAt: session.createdAt,
    },
  };
}

export async function revokeSessionFromRequest(req: Request): Promise<void> {
  const token = extractSessionToken(req);
  if (!token) return;

  const tokenHash = hashSessionToken(token);
  await db.session.deleteMany({
    where: { tokenHash },
  });
}
