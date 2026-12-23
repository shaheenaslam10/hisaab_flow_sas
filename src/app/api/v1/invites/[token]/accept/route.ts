import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { createSession, requireAuth, setSessionCookie } from "@/lib/auth";
import { acceptWorkspaceInvite } from "@/lib/invites";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";

const acceptInviteSchema = z.object({
  mode: z.enum(["signup", "login"]).optional(),
  name: z.string().trim().min(2).max(80).optional().or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(20).optional().or(z.literal("")),
  password: z.string().min(6).max(128).optional().or(z.literal("")),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;

    const limit = checkRateLimit({
      key: `invite-accept:${getClientIp(req)}:${token.slice(0, 24)}`,
      maxAttempts: 10,
      windowMs: 5 * 60 * 1000,
    });
    if (!limit.allowed) {
      return rateLimitExceededResponse(limit.retryAfterSeconds);
    }

    let authenticatedUserId: string | null = null;
    try {
      const auth = await requireAuth(req);
      authenticatedUserId = auth.user.id;
    } catch {
      authenticatedUserId = null;
    }

    let rawBody: unknown = {};
    try {
      rawBody = await req.json();
    } catch {
      rawBody = {};
    }
    const input = acceptInviteSchema.parse(rawBody ?? {});

    const result = await acceptWorkspaceInvite(token, {
      authenticatedUserId,
      mode: input.mode,
      name: input.name || undefined,
      email: input.email || undefined,
      phone: input.phone || undefined,
      password: input.password || undefined,
    });

    const response = apiSuccess(result, {}, 200);

    // If user joined while logged out, issue a fresh session cookie immediately
    if (!authenticatedUserId) {
      const { token: sessionToken, session } = await createSession(
        result.userId,
        req.headers.get("user-agent")
      );
      setSessionCookie(response, sessionToken, session.expiresAt);
    }

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
