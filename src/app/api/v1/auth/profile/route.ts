import { z } from "zod";
import { ApiError, apiSuccess, handleApiError } from "@/lib/api";
import {
  hashPassword,
  normalizePhone,
  requireAuth,
  verifyPassword,
} from "@/lib/auth";
import { db } from "@/lib/db";

const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(80).optional(),
    phone: z
      .string()
      .trim()
      .min(7, "Phone number is too short")
      .max(20)
      .nullable()
      .optional()
      .or(z.literal("")),
    preferredLocale: z.enum(["en", "ur"]).optional(),
    currentPassword: z.string().min(1).max(128).optional(),
    newPassword: z
      .string()
      .min(6, "New password must be at least 6 characters")
      .max(128)
      .optional(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.phone !== undefined ||
      d.preferredLocale !== undefined ||
      d.newPassword !== undefined,
    { message: "Provide a profile field, language, or password to update" }
  )
  .refine((d) => !d.newPassword || Boolean(d.currentPassword), {
    message: "Enter your current password to set a new password",
    path: ["currentPassword"],
  });

export async function PATCH(req: Request) {
  try {
    const { user, session } = await requireAuth(req);
    const rawBody: unknown = await req.json();
    const input = updateProfileSchema.parse(rawBody);

    const dbUser = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, passwordHash: true, phone: true },
    });

    if (!dbUser) {
      throw new ApiError(404, "USER_NOT_FOUND", "Account not found");
    }

    let nextPasswordHash: string | undefined;
    if (input.newPassword) {
      const valid = await verifyPassword(
        input.currentPassword ?? "",
        dbUser.passwordHash
      );
      if (!valid) {
        throw new ApiError(
          400,
          "INVALID_CURRENT_PASSWORD",
          "Current password is incorrect"
        );
      }
      nextPasswordHash = await hashPassword(input.newPassword);
    }

    let normalizedPhone: string | null | undefined;
    if (input.phone !== undefined) {
      normalizedPhone =
        input.phone && input.phone.trim().length > 0
          ? normalizePhone(input.phone)
          : null;

      if (normalizedPhone && normalizedPhone !== dbUser.phone) {
        const taken = await db.user.findFirst({
          where: { phone: normalizedPhone, id: { not: user.id } },
          select: { id: true },
        });
        if (taken) {
          throw new ApiError(
            409,
            "PHONE_IN_USE",
            "This phone number is already linked to another account"
          );
        }
      }
    }

    const updated = await db.$transaction(async (tx) => {
      const row = await tx.user.update({
        where: { id: user.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
          ...(input.preferredLocale !== undefined
            ? { preferredLocale: input.preferredLocale }
            : {}),
          ...(nextPasswordHash ? { passwordHash: nextPasswordHash } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          preferredLocale: true,
          isSuperAdmin: true,
          isActive: true,
          createdAt: true,
        },
      });

      let revokedSessions = 0;
      if (nextPasswordHash) {
        const res = await tx.session.deleteMany({
          where: {
            userId: user.id,
            id: { not: session.id },
          },
        });
        revokedSessions = res.count;
      }

      return { user: row, revokedSessions };
    });

    return apiSuccess(updated.user, {
      passwordChanged: Boolean(nextPasswordHash),
      revokedOtherSessions: updated.revokedSessions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
