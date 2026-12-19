import { apiSuccess, handleApiError } from "@/lib/api";
import { getAdminOverview, requireSuperAdmin } from "@/lib/super-admin";

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
    const overview = await getAdminOverview();
    return apiSuccess(overview);
  } catch (error) {
    return handleApiError(error);
  }
}
