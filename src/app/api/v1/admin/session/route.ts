import { z } from "zod";
import { apiSuccess, ApiError, handleApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { generateSessionToken, hashSessionToken, hashPassword, verifyPassword } from "@/lib/auth";
import { ADMIN_COOKIE, checkBrowser, cookieOptions, platformSession, requireSuperAdmin } from "@/lib/platform-auth";
import { checkRateLimit, getClientIp, rateLimitExceededResponse, resetRateLimitKey } from "@/lib/rate-limit";

const password = z.string().min(1).max(128);
const signIn = z.object({email: z.string().trim().email().max(191).toLowerCase(), password});

export async function POST(req: Request) {
  try {
    checkBrowser(req);
    const input = signIn.parse(await req.json());
    const rateKey = `admin-login:${getClientIp(req)}:${input.email}`;
    const limit = checkRateLimit({
      key: rateKey,
      maxAttempts: 6,
      windowMs: 15 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitExceededResponse(limit.retryAfterSeconds);
    }
    const account = await db.platformAdmin.findUnique({ where: {email: input.email} });
    const denied = new ApiError(401, "INVALID_LOGIN", "Check your platform credentials or try again later.");
    if (account?.lockedUntil && account.lockedUntil > new Date()) throw denied;
    const valid = await verifyPassword(input.password, account?.passwordHash ?? "scrypt$unavailable$" + "00".repeat(64));
    if (!account?.active || !valid) {
      if (account?.active) {
        const attempt = await db.platformAdmin.update({
          where: {id: account.id}, data: { failures: {increment: 1} }, select: {failures: true},
        });
        if (attempt.failures >= 6) await db.platformAdmin.update({
          where: {id: account.id}, data: { failures: 0, lockedUntil: new Date(Date.now() + 900000) },
        });
      }
      throw denied;
    }
    resetRateLimitKey(rateKey);
    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + 8 * 3600000);
    const previous = await platformSession(req.headers);
    await db.$transaction(async tx => {
      await tx.platformAdmin.update({
        where: {id: account.id, active: true, passwordHash: account.passwordHash},
        data: {failures: 0, lockedUntil: null},
      });
      await tx.platformSession.deleteMany({where: {OR: [
        {expiresAt: {lte: new Date()}}, ...(previous ? [{tokenHash: previous.tokenHash}] : []),
      ]}});
      await tx.platformSession.create({data: {adminId: account.id, tokenHash: hashSessionToken(token), expiresAt}});
      await tx.platformAudit.create({data: {adminId: account.id, action: "LOGIN", entityType: "PlatformAdmin", entityId: account.id, metadata: {}}});
    });
    const res = apiSuccess({email: account.email});
    res.cookies.set(ADMIN_COOKIE, token, {...cookieOptions, expires: expiresAt});
    return res;
  } catch (e) { return handleApiError(e); }
}

function signedOut() {
  const res = apiSuccess({signedOut: true});
  res.cookies.set(ADMIN_COOKIE, "", {...cookieOptions, maxAge: 0});
  return res;
}

export async function DELETE(req: Request) {
  try {
    checkBrowser(req);
    const session = await platformSession(req.headers);
    if (session) await db.platformSession.deleteMany({where: {tokenHash: session.tokenHash}});
    return signedOut();
  } catch (e) { return handleApiError(e); }
}

export async function PATCH(req: Request) {
  try {
    const {user} = await requireSuperAdmin(req);
    const input = z.object({currentPassword: password, newPassword: password.min(14)}).parse(await req.json());
    const admin = await db.platformAdmin.findUniqueOrThrow({where: {id: user.id}});
    if (!(await verifyPassword(input.currentPassword, admin.passwordHash)) || input.currentPassword === input.newPassword) {
      throw new ApiError(400, "INVALID_PASSWORD", "Check your current password and choose a different new password.");
    }
    const passwordHash = await hashPassword(input.newPassword);
    await db.$transaction([
      db.platformAdmin.update({where: {id: user.id, passwordHash: admin.passwordHash}, data: {passwordHash}}),
      db.platformSession.deleteMany({where: {adminId: user.id}}),
      db.platformAudit.create({data: {adminId: user.id, action: "PASSWORD_CHANGED", entityType: "PlatformAdmin", entityId: user.id, metadata: {}}}),
    ]);
    return signedOut();
  } catch (e) { return handleApiError(e); }
}
