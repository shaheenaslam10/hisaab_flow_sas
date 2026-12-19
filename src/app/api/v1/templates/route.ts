import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { listIndustryTemplates } from "@/lib/super-admin";

export async function GET(req: Request) {
  try {
    await requireAuth(req);
    const templates = await listIndustryTemplates({ activeOnly: true });
    return apiSuccess(templates);
  } catch (error) {
    return handleApiError(error);
  }
}
