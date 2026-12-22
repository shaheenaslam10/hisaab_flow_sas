import { apiSuccess, handleApiError } from "@/lib/api";
import { getPublicInviteInfo } from "@/lib/invites";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const info = await getPublicInviteInfo(token);
    return apiSuccess(info);
  } catch (error) {
    return handleApiError(error);
  }
}
