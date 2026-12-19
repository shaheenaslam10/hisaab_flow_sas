import { apiSuccess, handleApiError } from "@/lib/api";
import { clearSessionCookie, revokeSessionFromRequest } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    await revokeSessionFromRequest(req);
    const response = apiSuccess({ loggedOut: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
