import type {
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import type { I18nKey } from "@/lib/i18n";

export interface WorkspaceModules {
  units: boolean;
  agreements: boolean;
  schedules: boolean;
  assets: boolean;
}

export type SpaceGroup = "BUSINESS" | "LIFE";

export interface WorkspaceAccentTokens {
  badgeBg: string;
  badgeText: string;
  barBg: string;
  iconBg: string;
  iconText: string;
}

export interface WorkspaceUiProfile {
  group: SpaceGroup;
  accent: WorkspaceAccentTokens;
  modules: WorkspaceModules;
  hideGiveKharcha: boolean;
  peopleLabelKey: I18nKey;
  planLabelKey: I18nKey;
  planShortLabelKey: I18nKey;
  groupLabelKey: I18nKey;
}

export interface WorkspaceProfileInput {
  type: WorkspaceType;
  template: WorkspaceTemplate;
  enabledModules?: unknown;
}

export function getDefaultWorkspaceModules(
  type: WorkspaceType,
  template: WorkspaceTemplate
): WorkspaceModules {
  if (template === "FURNITURE_SHOP" || template === "WORKSHOP_FLEET") {
    return { units: true, agreements: true, schedules: true, assets: true };
  }
  if (template === "RETAIL_GENERAL") {
    return { units: true, agreements: false, schedules: true, assets: false };
  }
  if (template === "HOME_HOUSEHOLD") {
    return { units: false, agreements: false, schedules: true, assets: true };
  }
  if (type === "HOME") {
    return { units: false, agreements: false, schedules: true, assets: true };
  }
  // PERSONAL or CUSTOM
  return { units: false, agreements: false, schedules: true, assets: false };
}

export function parseEnabledModules(
  raw: unknown
): Partial<WorkspaceModules> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const parsed: Partial<WorkspaceModules> = {};
  if (typeof obj.units === "boolean") parsed.units = obj.units;
  if (typeof obj.agreements === "boolean") parsed.agreements = obj.agreements;
  if (typeof obj.schedules === "boolean") parsed.schedules = obj.schedules;
  if (typeof obj.assets === "boolean") parsed.assets = obj.assets;
  return Object.keys(parsed).length > 0 ? parsed : null;
}

export function resolveWorkspaceModules(
  workspace: WorkspaceProfileInput
): WorkspaceModules {
  const defaults = getDefaultWorkspaceModules(
    workspace.type,
    workspace.template
  );
  const overrides = parseEnabledModules(workspace.enabledModules);
  if (!overrides) return defaults;
  return {
    units: overrides.units ?? defaults.units,
    agreements: overrides.agreements ?? defaults.agreements,
    schedules: overrides.schedules ?? defaults.schedules,
    assets: overrides.assets ?? defaults.assets,
  };
}

export function getSpaceGroup(type: WorkspaceType): SpaceGroup {
  return type === "HOME" || type === "PERSONAL" ? "LIFE" : "BUSINESS";
}

const BUSINESS_BUILTIN_TEMPLATES = new Set<WorkspaceTemplate>([
  "FURNITURE_SHOP",
  "WORKSHOP_FLEET",
  "RETAIL_GENERAL",
]);

/**
 * Prevent accidental type/template mismatches (e.g., BUSINESS paired with
 * HOME_HOUSEHOLD, or HOME paired with a shop template) while preserving
 * CUSTOM and admin-created dynamic templates.
 */
export function normalizeWorkspaceTemplateForType(
  type: WorkspaceType,
  template: WorkspaceTemplate
): WorkspaceTemplate {
  const isBusiness = getSpaceGroup(type) === "BUSINESS";
  if (isBusiness && template === "HOME_HOUSEHOLD") {
    return type === "GODOWN" ? "WORKSHOP_FLEET" : "RETAIL_GENERAL";
  }
  if (type === "HOME" && BUSINESS_BUILTIN_TEMPLATES.has(template)) {
    return "HOME_HOUSEHOLD";
  }
  if (
    type === "PERSONAL" &&
    (BUSINESS_BUILTIN_TEMPLATES.has(template) || template === "HOME_HOUSEHOLD")
  ) {
    return "CUSTOM";
  }
  return template;
}

export function getWorkspaceAccent(
  type: WorkspaceType,
  template: WorkspaceTemplate
): WorkspaceAccentTokens {
  const isBusiness = getSpaceGroup(type) === "BUSINESS";

  if (!isBusiness && (type === "HOME" || template === "HOME_HOUSEHOLD")) {
    return {
      badgeBg: "bg-mint",
      badgeText: "text-[#141413]",
      barBg: "bg-mint",
      iconBg: "bg-mint",
      iconText: "text-[#141413]",
    };
  }
  if (type === "PERSONAL") {
    return {
      badgeBg: "bg-coral",
      badgeText: "text-white",
      barBg: "bg-coral",
      iconBg: "bg-coral",
      iconText: "text-white",
    };
  }
  if (type === "GODOWN" || template === "WORKSHOP_FLEET") {
    return {
      badgeBg: "bg-amber-pop",
      badgeText: "text-[#141413]",
      barBg: "bg-amber-pop",
      iconBg: "bg-amber-pop",
      iconText: "text-[#141413]",
    };
  }
  return {
    badgeBg: "bg-cobalt",
    badgeText: "text-white",
    barBg: "bg-cobalt",
    iconBg: "bg-cobalt",
    iconText: "text-white",
  };
}

export function getWorkspaceUiProfile(
  workspace: WorkspaceProfileInput
): WorkspaceUiProfile {
  const group = getSpaceGroup(workspace.type);
  const modules = resolveWorkspaceModules(workspace);
  const accent = getWorkspaceAccent(workspace.type, workspace.template);

  // BUSINESS / BRANCH / GODOWN spaces never fall back to HOME_HOUSEHOLD or PERSONAL copy
  // even when template is misconfigured or units/agreements modules are toggled off.
  const isBusiness = group === "BUSINESS";
  const isHome =
    !isBusiness &&
    (workspace.type === "HOME" || workspace.template === "HOME_HOUSEHOLD");
  const isPersonal = !isBusiness && workspace.type === "PERSONAL";

  const hideGiveKharcha = isHome || isPersonal;

  const peopleLabelKey: I18nKey = isHome
    ? "space.labelFamilyVendors"
    : isPersonal
      ? "space.labelBorrowLend"
      : "nav.people";

  const planLabelKey: I18nKey = isHome
    ? "space.labelBillsUpkeep"
    : isPersonal
      ? "space.labelRoutine"
      : "nav.plan";

  const planShortLabelKey: I18nKey =
    isHome || isPersonal ? "space.labelBillsShort" : "nav.planShort";

  const groupLabelKey: I18nKey =
    group === "LIFE" ? "space.badgeLife" : "space.badgeBusiness";

  return {
    group,
    accent,
    modules,
    hideGiveKharcha,
    peopleLabelKey,
    planLabelKey,
    planShortLabelKey,
    groupLabelKey,
  };
}
