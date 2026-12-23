import type {
  BillingCycle,
  MonetizationMode,
  PaymentMethod,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
  TenantPlan,
  WorkspaceType,
} from "@/generated/prisma/client";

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

export interface TenantBillingPaymentDTO {
  id: string;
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
