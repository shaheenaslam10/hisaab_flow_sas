import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "./api";
import { db } from "./db";
import { hashSessionToken } from "./auth";

export const ADMIN_COOKIE = process.env.NODE_ENV === "production" ? "__Host-hf_platform" : "hf_platform";
export const cookieOptions = {
  path: "/", secure: process.env.NODE_ENV === "production", httpOnly: true, sameSite: "strict" as const,
};

export function isEmbedded(headers: Headers) {
  return /HisaabFlowClient|; wv\)/i.test(headers.get("user-agent") ?? "");
}

export function checkBrowser(req: Request) {
  if (isEmbedded(req.headers)) throw new ApiError(403, "BROWSER_ONLY", "Open the platform portal in a browser.");
  if (req.method !== "GET") {
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== req.headers.get("host") ||
        (process.env.NODE_ENV === "production" && !origin.startsWith("https://"))) {
      throw new ApiError(403, "INVALID_ORIGIN", "Use the platform portal.");
    }
  }
}

export async function platformSession(headers: Headers) {
  if (isEmbedded(headers)) return null;
  const token = headers.get("cookie")?.split(";").map(s => s.trim())
    .find(s => s.startsWith(ADMIN_COOKIE + "="))?.slice(ADMIN_COOKIE.length + 1);
  if (!token) return null;
  const session = await db.platformSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { admin: { select: { id: true, email: true, name: true, active: true } } },
  });
  return session?.admin.active && session.expiresAt > new Date() ? session : null;
}

export async function requireSuperAdmin(req: Request) {
  checkBrowser(req);
  const session = await platformSession(req.headers);
  if (!session) throw new ApiError(401, "ADMIN_LOGIN_REQUIRED", "Sign in at /admin/login.");
  return { user: session.admin, session };
}

export async function writePlatformAudit(data: Prisma.PlatformAuditUncheckedCreateInput, tx?: Prisma.TransactionClient) {
  await (tx ?? db).platformAudit.create({ data });
}
