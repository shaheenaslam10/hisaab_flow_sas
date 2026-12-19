import { z } from "zod";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { requireWorkspaceRole } from "@/lib/rbac";
import { snoozeSchedule } from "@/lib/schedules";

const snoozeSchema = z.object({
  action: z.enum(["SNOOZE_1D", "SNOOZE_3D", "SKIP_CYCLE"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; scheduleId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, scheduleId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const rawBody: unknown = await req.json();
    const input = snoozeSchema.parse(rawBody);

    const updated = await snoozeSchedule(access, scheduleId, input.action);
    return apiSuccess(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
