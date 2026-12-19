import { z } from "zod";
import { AssetEventType } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { toDecimal } from "@/lib/ledger";
import { requireWorkspaceRole } from "@/lib/rbac";
import { recordAssetEvent } from "@/lib/schedules";

const createEventSchema = z.object({
  eventType: z.nativeEnum(AssetEventType),
  title: z.string().trim().min(2, "Event title must be at least 2 characters").max(140),
  amount: z.union([z.string(), z.number()]).default("0"),
  occurredAt: z.string().datetime().optional(),
  walletId: z.string().trim().min(1).nullable().optional(),
  partyId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
  attachmentId: z.string().trim().min(1).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId, assetId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "ledger:write");

    const rawBody: unknown = await req.json();
    const input = createEventSchema.parse(rawBody);

    const created = await recordAssetEvent(access, assetId, {
      eventType: input.eventType,
      title: input.title,
      amount: toDecimal(input.amount),
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : undefined,
      walletId: input.walletId ?? null,
      partyId: input.partyId ?? null,
      notes: input.notes ?? null,
      attachmentId: input.attachmentId,
    });

    return apiSuccess(created, {}, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
