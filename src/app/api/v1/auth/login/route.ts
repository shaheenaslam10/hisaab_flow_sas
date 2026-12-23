import { z } from "zod";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import {
  createSession,
  normalizeIdentifier,
  normalizePhone,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { db } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
  resetRateLimitKey,
} from "@/lib/rate-limit";
import { getUserWorkspaces } from "@/lib/workspace-queries";

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).optional(),
    email: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    password: z.string().min(1, "Password is required"),
  })
  .refine((data) => Boolean(data.identifier || data.email || data.phone), {
    message: "Enter your email or phone number",
    path: ["identifier"],
  });

export async function POST(req: Request) {
  try {
    const rawBody: unknown = await req.json();
    const input = loginSchema.parse(rawBody);

    const rawIdentifier = input.identifier ?? input.email ?? input.phone ?? "";
    const isEmail = rawIdentifier.includes("@");
    const emailLookup = isEmail ? normalizeIdentifier(rawIdentifier) : null;
    const phoneLookup = !isEmail ? normalizePhone(rawIdentifier) : null;

    const rateKey = `login:${getClientIp(req)}:${emailLookup ?? phoneLookup ?? "unknown"}`;
    const limit = checkRateLimit({
      key: rateKey,
      maxAttempts: 6,
      windowMs: 5 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitExceededResponse(limit.retryAfterSeconds);
    }

    const user = await db.user.findFirst({
      where: {
        deletedAt: null,
        ...(emailLookup ? { email: emailLookup } : { phone: phoneLookup }),
      },
    });

    if (!user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email/phone or password");
    }

    if (!user.isActive) {
      throw new ApiError(403, "ACCOUNT_DISABLED", "This account has been deactivated");
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email/phone or password");
    }

    resetRateLimitKey(rateKey);

    const { token, session } = await createSession(
      user.id,
      req.headers.get("user-agent")
    );
    const workspaces = await getUserWorkspaces(user.id);

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      isActive: user.isActive,
      createdAt: user.createdAt,
    };

    const response = apiSuccess({
      user: safeUser,
      token,
      workspaces,
    });
    setSessionCookie(response, token, session.expiresAt);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
