import { apiSuccess, handleApiError } from "@/lib/api";
import { listIndustryTemplates } from "@/lib/super-admin";

// Public read-only catalog of active industry templates (powers /register and + Create New Space)
export async function GET() {
  try {
    const templates = await listIndustryTemplates({ activeOnly: true });
    return apiSuccess(templates);
  } catch (error) {
    return handleApiError(error);
  }
}
