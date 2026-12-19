import { apiSuccess, handleApiError } from "@/lib/api";
import { getAndroidReleaseMeta } from "@/lib/releases";

export async function GET() {
  try {
    const meta = await getAndroidReleaseMeta();
    return apiSuccess(meta);
  } catch (error) {
    return handleApiError(error);
  }
}
