import { apiSuccess, handleApiError } from "@/lib/api";
import { getAndroidReleaseMeta } from "@/lib/releases";

export async function GET() {
  try {
    const meta = await getAndroidReleaseMeta();
    const response = apiSuccess(meta);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
