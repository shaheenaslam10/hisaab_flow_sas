import { AttachmentEntityType } from "@/generated/prisma/client";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { requireWorkspaceRole } from "@/lib/rbac";
import { storeUploadedImage } from "@/lib/storage";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { user } = await requireAuth(req);
    const { id: workspaceId } = await context.params;
    const access = await requireWorkspaceRole(user.id, workspaceId, "workspace:read");

    const formData = await req.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      throw new ApiError(400, "FILE_REQUIRED", "Attach an image file to upload");
    }

    const rawEntityType = formData.get("entityType");
    const rawEntityId = formData.get("entityId");
    const rawCaption = formData.get("caption");

    const entityType: AttachmentEntityType =
      typeof rawEntityType === "string" &&
      Object.values(AttachmentEntityType).includes(
        rawEntityType as AttachmentEntityType
      )
        ? (rawEntityType as AttachmentEntityType)
        : access.isContributorScoped
          ? "WORK_LOG"
          : access.isCustodianScoped
            ? "TRANSACTION"
            : "UNIT";

    if (
      access.isContributorScoped &&
      entityType !== "WORK_LOG" &&
      entityType !== "TRANSACTION"
    ) {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Contributors can only upload photos for work logs or receipts"
      );
    }
    if (access.isCustodianScoped && entityType !== "TRANSACTION") {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "Custodians can only upload receipt photos for their own transfers"
      );
    }

    const entityId =
      typeof rawEntityId === "string" && rawEntityId.trim().length > 0
        ? rawEntityId.trim()
        : "pending";

    const caption =
      typeof rawCaption === "string" && rawCaption.trim().length > 0
        ? rawCaption.trim().slice(0, 180)
        : null;

    const stored = await storeUploadedImage(workspaceId, fileEntry);

    const attachment = await db.attachment.create({
      data: {
        workspaceId,
        entityType,
        entityId,
        url: stored.url,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        caption,
        uploadedByUserId: user.id,
      },
    });

    return apiSuccess(
      {
        id: attachment.id,
        workspaceId: attachment.workspaceId,
        entityType: attachment.entityType,
        entityId: attachment.entityId,
        url: attachment.url,
        mimeType: attachment.mimeType,
        sizeBytes: attachment.sizeBytes,
        caption: attachment.caption,
        uploadedByUserId: attachment.uploadedByUserId,
        createdAt: attachment.createdAt.toISOString(),
      },
      {},
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
