import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  Prisma,
  type BillingCycle,
  type MonetizationMode,
  type PaymentMethod,
  type SubscriptionPaymentStatus,
  type SubscriptionStatus,
  type TenantPlan,
  type WorkspaceType,
} from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { db } from "@/lib/db";
import { writePlatformAudit } from "@/lib/platform-auth";
import {
  ALLOWED_IMAGE_MIMES,
  detectImageMimeFromBytes,
  getLocalDataDir,
  MAX_UPLOAD_BYTES,
  mimeForFilename,
  sanitizeMediaFilename,
  sanitizeMediaWorkspaceId,
} from "@/lib/storage";

const DAY_MS = 24 * 60 * 60 * 1000;

export type FeatureFlagKey =
  | "multiItemInvoices"
  | "agreementsAndFleet"
  | "fullBackups"
  | "csvExport";

export type PlanFeatureFlags = Record<FeatureFlagKey, boolean>;

export const ALL_FEATURES_ENABLED: PlanFeatureFlags = {
  multiItemInvoices: true,
  agreementsAndFleet: true,
  fullBackups: true,
  csvExport: true,
};

export interface PlanConfigDTO {
  plan: TenantPlan;
  displayName: string;
  displayNameUr: string;
  monthlyPricePkr: string;
  yearlyPricePkr: string;
  maxWorkspaces: number;
  maxMembers: number;
  featureFlags: PlanFeatureFlags;
  isActive: boolean;
}

export interface PlatformBillingConfigDTO {
  monetizationMode: MonetizationMode;
  trialDays: number;
  graceDays: number;
  jazzcashTitle: string | null;
  jazzcashNumber: string | null;
  easypaisaTitle: string | null;
  easypaisaNumber: string | null;
  bankName: string | null;
  bankTitle: string | null;
  bankIban: string | null;
  supportWhatsapp: string | null;
}

export const DEFAULT_BILLING_CONFIG: PlatformBillingConfigDTO = {
  monetizationMode: "FREE_LAUNCH",
  trialDays: 14,
  graceDays: 7,
  jazzcashTitle: null,
  jazzcashNumber: null,
  easypaisaTitle: null,
  easypaisaNumber: null,
  bankName: null,
  bankTitle: null,
  bankIban: null,
  supportWhatsapp: null,
};

export const DEFAULT_PLAN_CONFIGS: Record<TenantPlan, PlanConfigDTO> = {
  FREE: {
    plan: "FREE",
    displayName: "Free",
    displayNameUr: "مفت پلان",
    monthlyPricePkr: "0.00",
    yearlyPricePkr: "0.00",
    maxWorkspaces: 2,
    maxMembers: 4,
    featureFlags: {
      multiItemInvoices: false,
      agreementsAndFleet: false,
      fullBackups: false,
      csvExport: true,
    },
    isActive: true,
  },
  PRO: {
    plan: "PRO",
    displayName: "Pro",
    displayNameUr: "پرو پلان",
    monthlyPricePkr: "1200.00",
    yearlyPricePkr: "10000.00",
    maxWorkspaces: 10,
    maxMembers: 25,
    featureFlags: { ...ALL_FEATURES_ENABLED },
    isActive: true,
  },
  ENTERPRISE: {
    plan: "ENTERPRISE",
    displayName: "Enterprise",
    displayNameUr: "انٹرپرائز پلان",
    monthlyPricePkr: "3500.00",
    yearlyPricePkr: "30000.00",
    maxWorkspaces: 999,
    maxMembers: 999,
    featureFlags: { ...ALL_FEATURES_ENABLED },
    isActive: true,
  },
};

export function parsePlanFeatureFlags(
  raw: unknown,
  fallbackPlan: TenantPlan
): PlanFeatureFlags {
  const fallback = DEFAULT_PLAN_CONFIGS[fallbackPlan].featureFlags;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  return {
    multiItemInvoices:
      typeof obj.multiItemInvoices === "boolean"
        ? obj.multiItemInvoices
        : fallback.multiItemInvoices,
    agreementsAndFleet:
      typeof obj.agreementsAndFleet === "boolean"
        ? obj.agreementsAndFleet
        : fallback.agreementsAndFleet,
    fullBackups:
      typeof obj.fullBackups === "boolean"
        ? obj.fullBackups
        : fallback.fullBackups,
    csvExport:
      typeof obj.csvExport === "boolean" ? obj.csvExport : fallback.csvExport,
  };
}

export interface TenantBillingSnapshot {
  plan: TenantPlan;
  subscriptionStatus: SubscriptionStatus;
  billingCycle: BillingCycle | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  graceEndsAt: Date | null;
  trialEndsAt: Date | null;
  isCompFree: boolean;
  compPlan: TenantPlan | null;
  compNote: string | null;
  compExpiresAt: Date | null;
}

export type EffectiveAccessSource =
  | "FREE_LAUNCH"
  | "VIP_COMP"
  | "ACTIVE"
  | "GRACE"
  | "TRIAL"
  | "FREE"
  | "EXPIRED";

export interface EffectivePlanAccess {
  monetizationMode: MonetizationMode;
  effectivePlan: TenantPlan;
  storedPlan: TenantPlan;
  accessSource: EffectiveAccessSource;
  maxWorkspaces: number;
  maxMembers: number;
  featureFlags: PlanFeatureFlags;
  isCompFree: boolean;
  compPlan: TenantPlan | null;
  compNote: string | null;
  compExpiresAt: string | null;
  periodEnd: string | null;
  graceEndsAt: string | null;
  trialEndsAt: string | null;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
  isExpired: boolean;
}

/**
 * Pure, unit-testable access resolver:
 * 1. FREE_LAUNCH -> all features & generous launch caps unlocked, zero paywalls
 * 2. Active VIP/Comp -> owner-granted free PRO/ENTERPRISE (lifetime if compExpiresAt is null)
 * 3. Active Paid / Grace / Active Trial -> stored paid plan limits & flags
 * 4. FREE / Expired -> FREE tier soft-lock (full read access + core ledger always preserved)
 */
export function resolveEffectivePlan(
  tenant: TenantBillingSnapshot,
  billingConfig: Pick<PlatformBillingConfigDTO, "monetizationMode">,
  planConfigs: Record<TenantPlan, PlanConfigDTO>,
  now: Date = new Date()
): EffectivePlanAccess {
  const freeCfg = planConfigs.FREE ?? DEFAULT_PLAN_CONFIGS.FREE;
  const proCfg = planConfigs.PRO ?? DEFAULT_PLAN_CONFIGS.PRO;
  const compActive =
    tenant.isCompFree &&
    (!tenant.compExpiresAt || tenant.compExpiresAt.getTime() > now.getTime());

  // 1. Master FREE_LAUNCH mode — everything unlocked, zero paywall pressure
  if (billingConfig.monetizationMode === "FREE_LAUNCH") {
    const launchPlan: TenantPlan =
      tenant.plan === "ENTERPRISE" ||
      (compActive && tenant.compPlan === "ENTERPRISE")
        ? "ENTERPRISE"
        : "PRO";
    const launchCfg = planConfigs[launchPlan] ?? proCfg;
    return {
      monetizationMode: "FREE_LAUNCH",
      effectivePlan: launchPlan,
      storedPlan: tenant.plan,
      accessSource: "FREE_LAUNCH",
      maxWorkspaces: Math.max(10, launchCfg.maxWorkspaces),
      maxMembers: Math.max(25, launchCfg.maxMembers),
      featureFlags: { ...ALL_FEATURES_ENABLED },
      isCompFree: compActive,
      compPlan: compActive ? (tenant.compPlan ?? "PRO") : null,
      compNote: compActive ? tenant.compNote : null,
      compExpiresAt:
        compActive && tenant.compExpiresAt
          ? tenant.compExpiresAt.toISOString()
          : null,
      periodEnd: tenant.currentPeriodEnd
        ? tenant.currentPeriodEnd.toISOString()
        : null,
      graceEndsAt: tenant.graceEndsAt ? tenant.graceEndsAt.toISOString() : null,
      trialEndsAt: tenant.trialEndsAt ? tenant.trialEndsAt.toISOString() : null,
      daysRemaining: null,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  // 2. Owner-granted VIP / Comp Free account (stays unlocked even in FREEMIUM)
  if (compActive) {
    const grantedPlan: TenantPlan =
      tenant.compPlan === "ENTERPRISE" ? "ENTERPRISE" : "PRO";
    const grantedCfg = planConfigs[grantedPlan] ?? proCfg;
    const daysRemaining = tenant.compExpiresAt
      ? Math.max(
          0,
          Math.ceil((tenant.compExpiresAt.getTime() - now.getTime()) / DAY_MS)
        )
      : null;
    return {
      monetizationMode: "FREEMIUM",
      effectivePlan: grantedPlan,
      storedPlan: tenant.plan,
      accessSource: "VIP_COMP",
      maxWorkspaces: grantedCfg.maxWorkspaces,
      maxMembers: grantedCfg.maxMembers,
      featureFlags: { ...grantedCfg.featureFlags },
      isCompFree: true,
      compPlan: grantedPlan,
      compNote: tenant.compNote,
      compExpiresAt: tenant.compExpiresAt
        ? tenant.compExpiresAt.toISOString()
        : null,
      periodEnd: tenant.compExpiresAt ? tenant.compExpiresAt.toISOString() : null,
      graceEndsAt: null,
      trialEndsAt: null,
      daysRemaining,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  // 3. Active Paid Subscription
  if (
    tenant.subscriptionStatus === "ACTIVE" &&
    tenant.plan !== "FREE" &&
    (!tenant.currentPeriodEnd ||
      tenant.currentPeriodEnd.getTime() > now.getTime())
  ) {
    const activeCfg = planConfigs[tenant.plan] ?? proCfg;
    const daysRemaining = tenant.currentPeriodEnd
      ? Math.max(
          0,
          Math.ceil((tenant.currentPeriodEnd.getTime() - now.getTime()) / DAY_MS)
        )
      : null;
    return {
      monetizationMode: "FREEMIUM",
      effectivePlan: tenant.plan,
      storedPlan: tenant.plan,
      accessSource: "ACTIVE",
      maxWorkspaces: activeCfg.maxWorkspaces,
      maxMembers: activeCfg.maxMembers,
      featureFlags: { ...activeCfg.featureFlags },
      isCompFree: false,
      compPlan: null,
      compNote: null,
      compExpiresAt: null,
      periodEnd: tenant.currentPeriodEnd
        ? tenant.currentPeriodEnd.toISOString()
        : null,
      graceEndsAt: tenant.graceEndsAt ? tenant.graceEndsAt.toISOString() : null,
      trialEndsAt: null,
      daysRemaining,
      isExpiringSoon: daysRemaining !== null && daysRemaining <= 7,
      isExpired: false,
    };
  }

  // 4. Grace Window after Period End
  if (
    (tenant.subscriptionStatus === "ACTIVE" ||
      tenant.subscriptionStatus === "PAST_DUE") &&
    tenant.plan !== "FREE" &&
    tenant.graceEndsAt &&
    tenant.graceEndsAt.getTime() > now.getTime()
  ) {
    const graceCfg = planConfigs[tenant.plan] ?? proCfg;
    const daysRemaining = Math.max(
      0,
      Math.ceil((tenant.graceEndsAt.getTime() - now.getTime()) / DAY_MS)
    );
    return {
      monetizationMode: "FREEMIUM",
      effectivePlan: tenant.plan,
      storedPlan: tenant.plan,
      accessSource: "GRACE",
      maxWorkspaces: graceCfg.maxWorkspaces,
      maxMembers: graceCfg.maxMembers,
      featureFlags: { ...graceCfg.featureFlags },
      isCompFree: false,
      compPlan: null,
      compNote: null,
      compExpiresAt: null,
      periodEnd: tenant.currentPeriodEnd
        ? tenant.currentPeriodEnd.toISOString()
        : null,
      graceEndsAt: tenant.graceEndsAt.toISOString(),
      trialEndsAt: null,
      daysRemaining,
      isExpiringSoon: true,
      isExpired: false,
    };
  }

  // 5. Active Trial
  if (
    tenant.subscriptionStatus === "TRIAL" &&
    tenant.trialEndsAt &&
    tenant.trialEndsAt.getTime() > now.getTime()
  ) {
    const trialPlan: TenantPlan =
      tenant.plan === "ENTERPRISE" ? "ENTERPRISE" : "PRO";
    const trialCfg = planConfigs[trialPlan] ?? proCfg;
    const daysRemaining = Math.max(
      0,
      Math.ceil((tenant.trialEndsAt.getTime() - now.getTime()) / DAY_MS)
    );
    return {
      monetizationMode: "FREEMIUM",
      effectivePlan: trialPlan,
      storedPlan: tenant.plan,
      accessSource: "TRIAL",
      maxWorkspaces: trialCfg.maxWorkspaces,
      maxMembers: trialCfg.maxMembers,
      featureFlags: { ...trialCfg.featureFlags },
      isCompFree: false,
      compPlan: null,
      compNote: null,
      compExpiresAt: null,
      periodEnd: tenant.trialEndsAt.toISOString(),
      graceEndsAt: null,
      trialEndsAt: tenant.trialEndsAt.toISOString(),
      daysRemaining,
      isExpiringSoon: daysRemaining <= 7,
      isExpired: false,
    };
  }

  // 6. Legacy admin-assigned PRO/ENTERPRISE with no period end & subscriptionStatus=FREE
  if (
    tenant.plan !== "FREE" &&
    tenant.subscriptionStatus === "FREE" &&
    !tenant.currentPeriodEnd &&
    !tenant.trialEndsAt
  ) {
    const directCfg = planConfigs[tenant.plan] ?? proCfg;
    return {
      monetizationMode: "FREEMIUM",
      effectivePlan: tenant.plan,
      storedPlan: tenant.plan,
      accessSource: "ACTIVE",
      maxWorkspaces: directCfg.maxWorkspaces,
      maxMembers: directCfg.maxMembers,
      featureFlags: { ...directCfg.featureFlags },
      isCompFree: false,
      compPlan: null,
      compNote: null,
      compExpiresAt: null,
      periodEnd: null,
      graceEndsAt: null,
      trialEndsAt: null,
      daysRemaining: null,
      isExpiringSoon: false,
      isExpired: false,
    };
  }

  // 7. FREE or EXPIRED (soft-lock back to FREE caps & flags)
  const wasExpired =
    tenant.subscriptionStatus === "EXPIRED" ||
    tenant.subscriptionStatus === "PAST_DUE" ||
    Boolean(
      tenant.currentPeriodEnd &&
        tenant.currentPeriodEnd.getTime() <= now.getTime()
    ) ||
    Boolean(
      tenant.trialEndsAt && tenant.trialEndsAt.getTime() <= now.getTime()
    ) ||
    Boolean(
      tenant.isCompFree &&
        tenant.compExpiresAt &&
        tenant.compExpiresAt.getTime() <= now.getTime()
    );

  return {
    monetizationMode: "FREEMIUM",
    effectivePlan: "FREE",
    storedPlan: tenant.plan,
    accessSource: wasExpired ? "EXPIRED" : "FREE",
    maxWorkspaces: freeCfg.maxWorkspaces,
    maxMembers: freeCfg.maxMembers,
    featureFlags: { ...freeCfg.featureFlags },
    isCompFree: false,
    compPlan: null,
    compNote: null,
    compExpiresAt: null,
    periodEnd: tenant.currentPeriodEnd
      ? tenant.currentPeriodEnd.toISOString()
      : tenant.trialEndsAt
        ? tenant.trialEndsAt.toISOString()
        : null,
    graceEndsAt: tenant.graceEndsAt ? tenant.graceEndsAt.toISOString() : null,
    trialEndsAt: tenant.trialEndsAt ? tenant.trialEndsAt.toISOString() : null,
    daysRemaining: wasExpired ? 0 : null,
    isExpiringSoon: false,
    isExpired: wasExpired,
  };
}

/**
 * Pure helper calculating subscription period dates (early renewal extends from currentPeriodEnd).
 */
export function calculateSubscriptionPeriod(params: {
  currentPeriodEnd?: Date | null;
  billingCycle: BillingCycle;
  graceDays: number;
  now?: Date;
}): {
  periodStart: Date;
  periodEnd: Date;
  graceEndsAt: Date;
} {
  const now = params.now ?? new Date();
  const periodStart =
    params.currentPeriodEnd && params.currentPeriodEnd.getTime() > now.getTime()
      ? new Date(params.currentPeriodEnd.getTime())
      : new Date(now.getTime());
  const durationDays = params.billingCycle === "YEARLY" ? 365 : 30;
  const periodEnd = new Date(periodStart.getTime() + durationDays * DAY_MS);
  const graceEndsAt = new Date(
    periodEnd.getTime() + Math.max(0, params.graceDays) * DAY_MS
  );
  return { periodStart, periodEnd, graceEndsAt };
}

/**
 * Sensible starter workspace name for multi-select registration cards.
 */
export function defaultSpaceNameForTemplate(
  templateCode: string,
  fallbackName?: string
): string {
  switch (templateCode.toUpperCase()) {
    case "FURNITURE_SHOP":
      return "Main Furniture Shop";
    case "WORKSHOP_FLEET":
      return "Godown & Workshop";
    case "RETAIL_GENERAL":
      return "General Retail Shop";
    case "HOME_HOUSEHOLD":
      return "Family Home";
    case "CUSTOM":
      return "Personal Wallet";
    default:
      return fallbackName?.trim() || "My Workspace";
  }
}

export type SpaceNameMismatchWarning =
  | "BUSINESS_NAMED_HOME"
  | "HOME_NAMED_BUSINESS"
  | null;

const HOME_NAME_RE =
  /(^|\s)(home|house|household|family|ghar|گھر|خاندان|گھریلو)(\s|$)/i;
const BUSINESS_NAME_RE =
  /(^|\s)(shop|store|mart|showroom|factory|godown|workshop|business|دکان|شوروم|گودام|کاروبار)(\s|$)/i;

/**
 * Non-blocking UX helper warning when a user names a Business space "Home" or a Home space "Shop".
 */
export function detectSpaceNameMismatch(
  workspaceType: WorkspaceType,
  name: string
): SpaceNameMismatchWarning {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const isBusiness =
    workspaceType === "BUSINESS" ||
    workspaceType === "BRANCH" ||
    workspaceType === "GODOWN";
  if (isBusiness && HOME_NAME_RE.test(trimmed)) {
    return "BUSINESS_NAMED_HOME";
  }
  if (!isBusiness && BUSINESS_NAME_RE.test(trimmed)) {
    return "HOME_NAMED_BUSINESS";
  }
  return null;
}

export async function getPlatformBillingConfig(): Promise<PlatformBillingConfigDTO> {
  const row = await db.platformBillingConfig.findUnique({
    where: { id: "default" },
  });
  if (!row) {
    return { ...DEFAULT_BILLING_CONFIG };
  }
  return {
    monetizationMode: row.monetizationMode,
    trialDays: row.trialDays,
    graceDays: row.graceDays,
    jazzcashTitle: row.jazzcashTitle,
    jazzcashNumber: row.jazzcashNumber,
    easypaisaTitle: row.easypaisaTitle,
    easypaisaNumber: row.easypaisaNumber,
    bankName: row.bankName,
    bankTitle: row.bankTitle,
    bankIban: row.bankIban,
    supportWhatsapp: row.supportWhatsapp,
  };
}

export async function getPlanConfigsMap(): Promise<
  Record<TenantPlan, PlanConfigDTO>
> {
  const rows = await db.planConfig.findMany({
    orderBy: { plan: "asc" },
  });

  const map: Record<TenantPlan, PlanConfigDTO> = {
    FREE: { ...DEFAULT_PLAN_CONFIGS.FREE },
    PRO: { ...DEFAULT_PLAN_CONFIGS.PRO },
    ENTERPRISE: { ...DEFAULT_PLAN_CONFIGS.ENTERPRISE },
  };

  for (const row of rows) {
    map[row.plan] = {
      plan: row.plan,
      displayName: row.displayName,
      displayNameUr: row.displayNameUr,
      monthlyPricePkr: row.monthlyPricePkr.toFixed(2),
      yearlyPricePkr: row.yearlyPricePkr.toFixed(2),
      maxWorkspaces: row.maxWorkspaces,
      maxMembers: row.maxMembers,
      featureFlags: parsePlanFeatureFlags(row.featureFlags, row.plan),
      isActive: row.isActive,
    };
  }

  return map;
}

export async function getBillingSnapshotForTenant(tenantId: string): Promise<{
  config: PlatformBillingConfigDTO;
  plans: Record<TenantPlan, PlanConfigDTO>;
  effective: EffectivePlanAccess;
  tenantName: string;
} | null> {
  const [tenant, config, plans] = await Promise.all([
    db.tenant.findFirst({
      where: { id: tenantId, deletedAt: null },
      select: {
        name: true,
        plan: true,
        subscriptionStatus: true,
        billingCycle: true,
        currentPeriodStart: true,
        currentPeriodEnd: true,
        graceEndsAt: true,
        trialEndsAt: true,
        isCompFree: true,
        compPlan: true,
        compNote: true,
        compExpiresAt: true,
      },
    }),
    getPlatformBillingConfig(),
    getPlanConfigsMap(),
  ]);

  if (!tenant) return null;

  const effective = resolveEffectivePlan(tenant, config, plans);
  return { config, plans, effective, tenantName: tenant.name };
}

export interface SubscriptionPaymentDTO {
  id: string;
  tenantId: string;
  tenantName: string;
  ownerName: string;
  ownerContact: string;
  requestedPlan: TenantPlan;
  billingCycle: BillingCycle;
  amountPkr: string;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  proofUrl: string | null;
  status: SubscriptionPaymentStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  receiptNumber: string | null;
  createdAt: string;
}

export async function savePrivatePaymentProof(
  tenantId: string,
  file: File
): Promise<string> {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    throw new ApiError(
      400,
      "UNSUPPORTED_MEDIA",
      "Payment proof must be a WebP, JPEG, or PNG screenshot"
    );
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    throw new ApiError(
      400,
      "FILE_TOO_LARGE",
      "Payment proof image must be between 1 byte and 2MB"
    );
  }
  const safeTenant = sanitizeMediaWorkspaceId(tenantId);
  if (!safeTenant) {
    throw new ApiError(400, "INVALID_TENANT", "Invalid tenant identifier");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime) {
    throw new ApiError(
      400,
      "UNSUPPORTED_MEDIA",
      "File content is not a valid WebP, JPEG, or PNG image"
    );
  }
  const ext =
    detectedMime === "image/webp"
      ? "webp"
      : detectedMime === "image/jpeg"
        ? "jpg"
        : "png";
  const filename = `${crypto.randomUUID()}.${ext}`;
  const dir = path.join(getLocalDataDir(), "billing-proofs", safeTenant);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), buffer);

  return `${safeTenant}/${filename}`;
}

export async function resolvePrivatePaymentProofFile(
  storedRelPath: string
): Promise<{ filePath: string; mimeType: string } | null> {
  const parts = storedRelPath.split("/");
  if (parts.length !== 2) return null;
  const safeTenant = sanitizeMediaWorkspaceId(parts[0]);
  const safeFile = sanitizeMediaFilename(parts[1]);
  if (!safeTenant || !safeFile) return null;
  const mimeType = mimeForFilename(safeFile);
  if (!mimeType) return null;
  const filePath = path.join(
    getLocalDataDir(),
    "billing-proofs",
    safeTenant,
    safeFile
  );
  try {
    const stat = await fs.stat(/*turbopackIgnore: true*/ filePath);
    if (!stat.isFile()) return null;
    return { filePath, mimeType };
  } catch {
    return null;
  }
}

export async function approveSubscriptionPayment(params: {
  paymentId: string;
  adminId: string;
  reviewNote?: string | null;
}): Promise<{
  paymentId: string;
  receiptNumber: string;
  tenantId: string;
  plan: TenantPlan;
  periodStart: string;
  periodEnd: string;
}> {
  const config = await getPlatformBillingConfig();

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`SubscriptionPayment\` WHERE id = ${params.paymentId} FOR UPDATE`;

    const payment = await tx.subscriptionPayment.findUnique({
      where: { id: params.paymentId },
      include: {
        tenant: {
          select: {
            id: true,
            name: true,
            plan: true,
            currentPeriodEnd: true,
          },
        },
      },
    });

    if (!payment) {
      throw new ApiError(404, "PAYMENT_NOT_FOUND", "Payment submission not found");
    }

    if (payment.status !== "PENDING") {
      throw new ApiError(
        400,
        "ALREADY_REVIEWED",
        `This payment was already ${payment.status.toLowerCase()}`
      );
    }

    // Lock tenant row to prevent overlapping renewals and generate sequential receipt number
    await tx.$queryRaw`SELECT id FROM \`Tenant\` WHERE id = ${payment.tenantId} FOR UPDATE`;

    const approvedCount = await tx.subscriptionPayment.count({
      where: { status: "APPROVED" },
    });
    let receiptNumber = `SUB-${String(approvedCount + 1).padStart(4, "0")}`;
    for (let offset = 1; offset <= 25; offset += 1) {
      const exists = await tx.subscriptionPayment.findUnique({
        where: { receiptNumber },
        select: { id: true },
      });
      if (!exists) break;
      receiptNumber = `SUB-${String(approvedCount + 1 + offset).padStart(4, "0")}`;
    }

    const { periodStart, periodEnd, graceEndsAt } = calculateSubscriptionPeriod({
      currentPeriodEnd: payment.tenant.currentPeriodEnd,
      billingCycle: payment.billingCycle,
      graceDays: config.graceDays,
    });

    const now = new Date();
    const aiQuotaByPlan: Record<TenantPlan, number> = {
      FREE: 100,
      PRO: 1000,
      ENTERPRISE: 10000,
    };

    await tx.subscriptionPayment.update({
      where: { id: payment.id },
      data: {
        status: "APPROVED",
        reviewedByAdminId: params.adminId,
        reviewedAt: now,
        reviewNote: params.reviewNote?.trim() || null,
        periodStart,
        periodEnd,
        receiptNumber,
      },
    });

    await tx.tenant.update({
      where: { id: payment.tenantId },
      data: {
        plan: payment.requestedPlan,
        subscriptionStatus: "ACTIVE",
        billingCycle: payment.billingCycle,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceEndsAt,
        aiMonthlyQuota: aiQuotaByPlan[payment.requestedPlan],
      },
    });

    await writePlatformAudit(
      {
        adminId: params.adminId,
        action: "SUBSCRIPTION_PAYMENT_APPROVED",
        entityType: "SubscriptionPayment",
        entityId: payment.id,
        metadata: {
          tenantId: payment.tenantId,
          tenantName: payment.tenant.name,
          requestedPlan: payment.requestedPlan,
          billingCycle: payment.billingCycle,
          amountPkr: payment.amountPkr.toFixed(2),
          receiptNumber,
          periodStart: periodStart.toISOString(),
          periodEnd: periodEnd.toISOString(),
        },
      },
      tx
    );

    return {
      paymentId: payment.id,
      receiptNumber,
      tenantId: payment.tenantId,
      plan: payment.requestedPlan,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    };
  });
}

export async function rejectSubscriptionPayment(params: {
  paymentId: string;
  adminId: string;
  reviewNote: string;
}): Promise<{ paymentId: string; status: SubscriptionPaymentStatus }> {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM \`SubscriptionPayment\` WHERE id = ${params.paymentId} FOR UPDATE`;

    const payment = await tx.subscriptionPayment.findUnique({
      where: { id: params.paymentId },
      select: { id: true, tenantId: true, status: true, transactionRef: true },
    });

    if (!payment) {
      throw new ApiError(404, "PAYMENT_NOT_FOUND", "Payment submission not found");
    }
    if (payment.status !== "PENDING") {
      throw new ApiError(
        400,
        "ALREADY_REVIEWED",
        `This payment was already ${payment.status.toLowerCase()}`
      );
    }

    await tx.subscriptionPayment.update({
      where: { id: payment.id },
      data: {
        status: "REJECTED",
        reviewedByAdminId: params.adminId,
        reviewedAt: new Date(),
        reviewNote: params.reviewNote.trim(),
      },
    });

    await writePlatformAudit(
      {
        adminId: params.adminId,
        action: "SUBSCRIPTION_PAYMENT_REJECTED",
        entityType: "SubscriptionPayment",
        entityId: payment.id,
        metadata: {
          tenantId: payment.tenantId,
          transactionRef: payment.transactionRef,
          reviewNote: params.reviewNote.trim(),
        },
      },
      tx
    );

    return { paymentId: payment.id, status: "REJECTED" };
  });
}

export function formatPkrDecimal(value: Prisma.Decimal | string | number): string {
  const num = Number(value) || 0;
  return `Rs. ${num.toLocaleString("en-PK", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
