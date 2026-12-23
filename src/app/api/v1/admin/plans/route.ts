import { z } from "zod";
import { MonetizationMode, TenantPlan } from "@/generated/prisma/client";
import { apiSuccess, handleApiError } from "@/lib/api";
import {
  getPlanConfigsMap,
  getPlatformBillingConfig,
} from "@/lib/billing";
import { db } from "@/lib/db";
import { toDecimal } from "@/lib/ledger";
import { writePlatformAudit } from "@/lib/platform-auth";
import { requireSuperAdmin } from "@/lib/super-admin";

const featureFlagsSchema = z.object({
  multiItemInvoices: z.boolean(),
  agreementsAndFleet: z.boolean(),
  fullBackups: z.boolean(),
  csvExport: z.boolean(),
});

const planUpdateSchema = z.object({
  plan: z.nativeEnum(TenantPlan),
  displayName: z.string().trim().min(1).max(60),
  displayNameUr: z.string().trim().min(1).max(60),
  monthlyPricePkr: z.union([z.string(), z.number()]),
  yearlyPricePkr: z.union([z.string(), z.number()]),
  maxWorkspaces: z.number().int().min(1).max(9999),
  maxMembers: z.number().int().min(1).max(9999),
  featureFlags: featureFlagsSchema,
  isActive: z.boolean().default(true),
});

const updateBillingAndPlansSchema = z.object({
  config: z
    .object({
      monetizationMode: z.nativeEnum(MonetizationMode).optional(),
      trialDays: z.number().int().min(0).max(90).optional(),
      graceDays: z.number().int().min(0).max(60).optional(),
      jazzcashTitle: z.string().trim().max(100).nullable().optional(),
      jazzcashNumber: z.string().trim().max(40).nullable().optional(),
      easypaisaTitle: z.string().trim().max(100).nullable().optional(),
      easypaisaNumber: z.string().trim().max(40).nullable().optional(),
      bankName: z.string().trim().max(100).nullable().optional(),
      bankTitle: z.string().trim().max(100).nullable().optional(),
      bankIban: z.string().trim().max(60).nullable().optional(),
      supportWhatsapp: z.string().trim().max(40).nullable().optional(),
    })
    .optional(),
  plans: z.array(planUpdateSchema).max(3).optional(),
});

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
    const [config, planMap] = await Promise.all([
      getPlatformBillingConfig(),
      getPlanConfigsMap(),
    ]);
    return apiSuccess({
      config,
      plans: [planMap.FREE, planMap.PRO, planMap.ENTERPRISE],
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(req: Request) {
  try {
    const { user: admin } = await requireSuperAdmin(req);
    const rawBody: unknown = await req.json();
    const input = updateBillingAndPlansSchema.parse(rawBody);

    const optStr = (v: string | null | undefined) =>
      v === undefined ? undefined : v && v.trim().length > 0 ? v.trim() : null;

    await db.$transaction(async (tx) => {
      if (input.config) {
        const c = input.config;
        await tx.platformBillingConfig.upsert({
          where: { id: "default" },
          create: {
            id: "default",
            monetizationMode: c.monetizationMode ?? "FREE_LAUNCH",
            trialDays: c.trialDays ?? 14,
            graceDays: c.graceDays ?? 7,
            jazzcashTitle: optStr(c.jazzcashTitle) ?? null,
            jazzcashNumber: optStr(c.jazzcashNumber) ?? null,
            easypaisaTitle: optStr(c.easypaisaTitle) ?? null,
            easypaisaNumber: optStr(c.easypaisaNumber) ?? null,
            bankName: optStr(c.bankName) ?? null,
            bankTitle: optStr(c.bankTitle) ?? null,
            bankIban: optStr(c.bankIban) ?? null,
            supportWhatsapp: optStr(c.supportWhatsapp) ?? null,
          },
          update: {
            ...(c.monetizationMode !== undefined
              ? { monetizationMode: c.monetizationMode }
              : {}),
            ...(c.trialDays !== undefined ? { trialDays: c.trialDays } : {}),
            ...(c.graceDays !== undefined ? { graceDays: c.graceDays } : {}),
            ...(c.jazzcashTitle !== undefined
              ? { jazzcashTitle: optStr(c.jazzcashTitle) }
              : {}),
            ...(c.jazzcashNumber !== undefined
              ? { jazzcashNumber: optStr(c.jazzcashNumber) }
              : {}),
            ...(c.easypaisaTitle !== undefined
              ? { easypaisaTitle: optStr(c.easypaisaTitle) }
              : {}),
            ...(c.easypaisaNumber !== undefined
              ? { easypaisaNumber: optStr(c.easypaisaNumber) }
              : {}),
            ...(c.bankName !== undefined
              ? { bankName: optStr(c.bankName) }
              : {}),
            ...(c.bankTitle !== undefined
              ? { bankTitle: optStr(c.bankTitle) }
              : {}),
            ...(c.bankIban !== undefined
              ? { bankIban: optStr(c.bankIban) }
              : {}),
            ...(c.supportWhatsapp !== undefined
              ? { supportWhatsapp: optStr(c.supportWhatsapp) }
              : {}),
          },
        });
      }

      if (input.plans && input.plans.length > 0) {
        for (const p of input.plans) {
          const monthly = toDecimal(p.monthlyPricePkr);
          const yearly = toDecimal(p.yearlyPricePkr);
          if (monthly.lessThan(0) || yearly.lessThan(0)) {
            throw new Error("Plan prices cannot be negative");
          }
          await tx.planConfig.upsert({
            where: { plan: p.plan },
            create: {
              plan: p.plan,
              displayName: p.displayName,
              displayNameUr: p.displayNameUr,
              monthlyPricePkr: monthly,
              yearlyPricePkr: yearly,
              maxWorkspaces: p.maxWorkspaces,
              maxMembers: p.maxMembers,
              featureFlags: p.featureFlags,
              isActive: p.plan === "FREE" ? true : p.isActive,
            },
            update: {
              displayName: p.displayName,
              displayNameUr: p.displayNameUr,
              monthlyPricePkr: monthly,
              yearlyPricePkr: yearly,
              maxWorkspaces: p.maxWorkspaces,
              maxMembers: p.maxMembers,
              featureFlags: p.featureFlags,
              isActive: p.plan === "FREE" ? true : p.isActive,
            },
          });
        }
      }

      await writePlatformAudit(
        {
          adminId: admin.id,
          action: "ADMIN_BILLING_CONFIG_UPDATED",
          entityType: "PlatformBillingConfig",
          entityId: "default",
          metadata: {
            monetizationMode: input.config?.monetizationMode ?? null,
            plansUpdated: input.plans?.map((p) => p.plan) ?? [],
          },
        },
        tx
      );
    });

    const [config, planMap] = await Promise.all([
      getPlatformBillingConfig(),
      getPlanConfigsMap(),
    ]);

    return apiSuccess({
      config,
      plans: [planMap.FREE, planMap.PRO, planMap.ENTERPRISE],
    });
  } catch (error) {
    return handleApiError(error);
  }
}
