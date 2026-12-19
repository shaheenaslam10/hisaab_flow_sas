import type {
  CategoryKind,
  Prisma,
  WalletType,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import { db } from "@/lib/db";

export interface TemplateCategorySeed {
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export interface IndustryTemplateSeed {
  code: string;
  name: string;
  description: string;
  icon: string;
  defaultWorkspaceType: WorkspaceType;
  defaultCategories: TemplateCategorySeed[];
}

const VALID_CATEGORY_KINDS = new Set<string>([
  "INCOME",
  "EXPENSE",
  "KHARCHA",
  "CAPITAL",
]);

const TEMPLATE_CATEGORIES: Record<WorkspaceTemplate, TemplateCategorySeed[]> = {
  FURNITURE_SHOP: [
    { name: "Furniture Sale", kind: "INCOME", icon: "trending-up", color: "#B4F461" },
    { name: "Booking Advance", kind: "INCOME", icon: "wallet", color: "#16A34A" },
    { name: "Polish", kind: "EXPENSE", icon: "paintbrush", color: "#F59E0B" },
    { name: "Mirror & Glass", kind: "EXPENSE", icon: "sparkles", color: "#3B5BFF" },
    { name: "Fittings & Locks", kind: "EXPENSE", icon: "wrench", color: "#FF5C35" },
    { name: "Transport & Delivery", kind: "EXPENSE", icon: "truck", color: "#FF5C35" },
    { name: "Pagri / Shop Rent", kind: "EXPENSE", icon: "building", color: "#141413" },
    { name: "Worker Kharcha", kind: "KHARCHA", icon: "hand-coins", color: "#F59E0B" },
    { name: "Owner Capital", kind: "CAPITAL", icon: "landmark", color: "#3B5BFF" },
  ],
  WORKSHOP_FLEET: [
    { name: "Workshop Dispatch", kind: "INCOME", icon: "package", color: "#B4F461" },
    { name: "Raw Wood & Sheets", kind: "EXPENSE", icon: "layers", color: "#FF5C35" },
    { name: "Polish & Hardware", kind: "EXPENSE", icon: "wrench", color: "#F59E0B" },
    { name: "Diesel & Fuel", kind: "EXPENSE", icon: "fuel", color: "#FF5C35" },
    { name: "Vehicle Maintenance", kind: "EXPENSE", icon: "truck", color: "#3B5BFF" },
    { name: "Worker Kharcha", kind: "KHARCHA", icon: "hand-coins", color: "#F59E0B" },
    { name: "Workshop Capital", kind: "CAPITAL", icon: "landmark", color: "#3B5BFF" },
  ],
  HOME_HOUSEHOLD: [
    { name: "Household Allowance", kind: "INCOME", icon: "wallet", color: "#B4F461" },
    { name: "Monthly Rashan", kind: "EXPENSE", icon: "shopping-basket", color: "#FF5C35" },
    { name: "Weekly Milk", kind: "EXPENSE", icon: "milk", color: "#3B5BFF" },
    { name: "Pampers & Kids", kind: "EXPENSE", icon: "baby", color: "#F59E0B" },
    { name: "Animals / Hens Feed", kind: "EXPENSE", icon: "wheat", color: "#16A34A" },
    { name: "Yearly Gandum", kind: "EXPENSE", icon: "sprout", color: "#F59E0B" },
    { name: "Utility Bills", kind: "EXPENSE", icon: "zap", color: "#FF5C35" },
    { name: "Daily Pocket Kharcha", kind: "KHARCHA", icon: "hand-coins", color: "#F59E0B" },
  ],
  RETAIL_GENERAL: [
    { name: "Counter Sales", kind: "INCOME", icon: "trending-up", color: "#B4F461" },
    { name: "Stock Purchase", kind: "EXPENSE", icon: "package", color: "#FF5C35" },
    { name: "Shop Rent & Bills", kind: "EXPENSE", icon: "building", color: "#141413" },
    { name: "Transport", kind: "EXPENSE", icon: "truck", color: "#3B5BFF" },
    { name: "Staff Kharcha", kind: "KHARCHA", icon: "hand-coins", color: "#F59E0B" },
    { name: "Owner Capital", kind: "CAPITAL", icon: "landmark", color: "#3B5BFF" },
  ],
  CUSTOM: [
    { name: "Income", kind: "INCOME", icon: "trending-up", color: "#B4F461" },
    { name: "General Expense", kind: "EXPENSE", icon: "receipt", color: "#FF5C35" },
    { name: "Allowance / Kharcha", kind: "KHARCHA", icon: "hand-coins", color: "#F59E0B" },
    { name: "Savings / Capital", kind: "CAPITAL", icon: "landmark", color: "#3B5BFF" },
  ],
};

export const DEFAULT_INDUSTRY_TEMPLATES: IndustryTemplateSeed[] = [
  {
    code: "FURNITURE_SHOP",
    name: "Furniture Shop & Showroom",
    description:
      "Multi-wallet sales, layered refurbish costs (polish, mirror, fittings), pass-through bookings, and worker kharcha.",
    icon: "store",
    defaultWorkspaceType: "BUSINESS",
    defaultCategories: TEMPLATE_CATEGORIES.FURNITURE_SHOP,
  },
  {
    code: "WORKSHOP_FLEET",
    name: "Godown, Workshop & Fleet",
    description:
      "Raw wood & nails inventory, polish workshop job logs, and loader rickshaw or van daily profit splits.",
    icon: "warehouse",
    defaultWorkspaceType: "GODOWN",
    defaultCategories: TEMPLATE_CATEGORIES.WORKSHOP_FLEET,
  },
  {
    code: "HOME_HOUSEHOLD",
    name: "Home & Family Expenses",
    description:
      "Daily allowances, weekly milk & pampers, monthly rashan, animals/hens feed, and yearly gandum budgets.",
    icon: "home",
    defaultWorkspaceType: "HOME",
    defaultCategories: TEMPLATE_CATEGORIES.HOME_HOUSEHOLD,
  },
  {
    code: "RETAIL_GENERAL",
    name: "General Retail & Trading",
    description:
      "Counter sales, supplier credit stock, shop rent, staff kharcha, and split customer collections.",
    icon: "shopping-bag",
    defaultWorkspaceType: "BUSINESS",
    defaultCategories: TEMPLATE_CATEGORIES.RETAIL_GENERAL,
  },
  {
    code: "CUSTOM",
    name: "Personal & Custom Ledger",
    description:
      "Clean, minimal categories for personal cash, savings, custodian tracking, or any custom venture.",
    icon: "sparkles",
    defaultWorkspaceType: "PERSONAL",
    defaultCategories: TEMPLATE_CATEGORIES.CUSTOM,
  },
];

export function parseTemplateCategoriesJson(value: unknown): TemplateCategorySeed[] {
  if (!Array.isArray(value)) return [];
  const result: TemplateCategorySeed[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const kind = typeof obj.kind === "string" ? obj.kind : "";
    if (!name || !VALID_CATEGORY_KINDS.has(kind)) continue;
    result.push({
      name,
      kind: kind as CategoryKind,
      icon: typeof obj.icon === "string" && obj.icon.trim() ? obj.icon.trim() : "receipt",
      color:
        typeof obj.color === "string" && obj.color.trim()
          ? obj.color.trim()
          : "#141413",
    });
  }
  return result;
}

export function getDefaultCategoriesForTemplate(
  template: WorkspaceTemplate
): TemplateCategorySeed[] {
  return TEMPLATE_CATEGORIES[template] ?? TEMPLATE_CATEGORIES.CUSTOM;
}

export async function applyTemplateCategoriesToWorkspace(
  workspaceId: string,
  categories: TemplateCategorySeed[],
  tx?: Prisma.TransactionClient
): Promise<{ addedCount: number; skippedCount: number; addedNames: string[] }> {
  const client = tx ?? db;
  const existing = await client.category.findMany({
    where: { workspaceId, deletedAt: null },
    select: { name: true },
  });
  const existingNames = new Set(existing.map((c) => c.name.trim().toLowerCase()));

  const toCreate = categories.filter(
    (item) => !existingNames.has(item.name.trim().toLowerCase())
  );

  if (toCreate.length > 0) {
    await client.category.createMany({
      data: toCreate.map((item) => ({
        workspaceId,
        name: item.name.trim(),
        kind: item.kind,
        icon: item.icon,
        color: item.color,
        isDefault: true,
      })),
    });
  }

  return {
    addedCount: toCreate.length,
    skippedCount: categories.length - toCreate.length,
    addedNames: toCreate.map((item) => item.name),
  };
}

export async function seedDefaultCategories(
  workspaceId: string,
  template: WorkspaceTemplate,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx ?? db;
  const existingCount = await client.category.count({
    where: { workspaceId, deletedAt: null },
  });

  if (existingCount > 0) return;

  const dbTemplate = await client.industryTemplate
    .findFirst({
      where: { code: template, isActive: true },
      select: { defaultCategories: true },
    })
    .catch(() => null);

  const parsed = dbTemplate
    ? parseTemplateCategoriesJson(dbTemplate.defaultCategories)
    : [];
  const seeds =
    parsed.length > 0 ? parsed : getDefaultCategoriesForTemplate(template);

  await client.category.createMany({
    data: seeds.map((item) => ({
      workspaceId,
      name: item.name,
      kind: item.kind,
      icon: item.icon,
      color: item.color,
      isDefault: true,
    })),
  });
}

export async function seedStarterWallet(
  workspaceId: string,
  ownerUserId: string,
  template: WorkspaceTemplate,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx ?? db;
  const existingCount = await client.wallet.count({
    where: { workspaceId, deletedAt: null },
  });
  if (existingCount > 0) return;

  let name = "My Cash Wallet";
  let type: WalletType = "CASH_HAND";

  if (template === "HOME_HOUSEHOLD") {
    name = "Home Cash Box";
    type = "CASH_HAND";
  } else if (template === "FURNITURE_SHOP" || template === "RETAIL_GENERAL") {
    name = "Shop Cash Till";
    type = "SHOP_TILL";
  } else if (template === "WORKSHOP_FLEET") {
    name = "Workshop Cash";
    type = "CASH_HAND";
  }

  await client.wallet.create({
    data: {
      workspaceId,
      ownerUserId,
      name,
      type,
      isExternalCustodian: false,
      openingBalance: 0,
      isActive: true,
    },
  });
}
