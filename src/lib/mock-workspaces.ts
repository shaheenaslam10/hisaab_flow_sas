import type {
  TenantPlan,
  WorkspaceRole,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";
import type { WorkspaceModules } from "@/lib/workspace-modules";

export type QuickActionId =
  | "log-expense"
  | "record-sale"
  | "transfer-cash"
  | "give-kharcha"
  | "snap-bill";

export interface AuthenticatedUserDTO {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  preferredLocale?: string;
  isActive: boolean;
}

export interface WorkspaceItemDTO {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantPlan: TenantPlan;
  name: string;
  type: WorkspaceType;
  template: WorkspaceTemplate;
  currency: string;
  enabledModules?: Partial<WorkspaceModules> | null;
  role: WorkspaceRole;
  canViewProfit: boolean;
  scopeNote: string | null;
}

export interface CustodianWallet {
  id: string;
  name: string;
  holder: string;
  balance: number;
}

export interface SmartNudge {
  id: string;
  title: string;
  subtitle: string;
  estimatedAmount: number;
  frequency: string;
  confirmed: boolean;
}

export interface PendingApproval {
  id: string;
  actor: string;
  summary: string;
  detail: string;
  amount: number;
  submittedAt: string;
  approved: boolean;
}

export interface ActivityEntry {
  id: string;
  label: string;
  party: string;
  wallet: string;
  amount: number;
  direction: "in" | "out" | "transfer";
  timeLabel: string;
}

export interface WorkspacePreviewMetrics {
  wallets: CustodianWallet[];
  toReceive: {
    total: number;
    partyCount: number;
    topParty: string;
  };
  toPay: {
    total: number;
    partyCount: number;
    topParty: string;
  };
  nudges: SmartNudge[];
  approvals: PendingApproval[];
  recentActivity: ActivityEntry[];
}

export const ROLE_LABELS: Record<WorkspaceRole, string> = {
  PRIMARY_OWNER: "Primary Owner",
  CO_OWNER: "Co-Owner",
  PARTNER: "Partner",
  MANAGER: "Manager",
  SALESMAN: "Salesman",
  CUSTODIAN: "Custodian",
  CONTRIBUTOR: "Contributor",
};

export const WORKSPACE_TYPE_LABELS: Record<WorkspaceType, string> = {
  BUSINESS: "Business",
  BRANCH: "Branch",
  GODOWN: "Godown",
  HOME: "Home",
  PERSONAL: "Personal",
};

export const TEMPLATE_LABELS: Record<WorkspaceTemplate, string> = {
  FURNITURE_SHOP: "Furniture Shop",
  HOME_HOUSEHOLD: "Home & Household",
  RETAIL_GENERAL: "General Retail",
  WORKSHOP_FLEET: "Workshop & Fleet",
  CUSTOM: "Custom",
};

const BUSINESS_PREVIEW: WorkspacePreviewMetrics = {
  wallets: [
    { id: "w-till", name: "Shop Till", holder: "Counter Cash", balance: 194000 },
    { id: "w-bank", name: "Meezan Bank", holder: "Owner Account", balance: 218500 },
    { id: "w-jazz", name: "JazzCash", holder: "Family Custodian", balance: 70000 },
  ],
  toReceive: { total: 146000, partyCount: 4, topParty: "Tariq Bridal Order" },
  toPay: { total: 68400, partyCount: 3, topParty: "Diamond Foam Agency" },
  nudges: [
    {
      id: "nudge-milk",
      title: "Weekly Milk not logged",
      subtitle: "Home Expenses reminder synced to your owner view",
      estimatedAmount: 2800,
      frequency: "Weekly",
      confirmed: false,
    },
    {
      id: "nudge-tea",
      title: "Shop Tea & Staff Refreshment",
      subtitle: "Usually logged by 6 PM every working day",
      estimatedAmount: 650,
      frequency: "Daily",
      confirmed: false,
    },
  ],
  approvals: [
    {
      id: "app-polish",
      actor: "Polish Team",
      summary: "Polish Team submitted 3 wardrobes",
      detail: "Walnut matte finish — 2 photo receipts attached",
      amount: 18000,
      submittedAt: "24m ago",
      approved: false,
    },
    {
      id: "app-driver",
      actor: "Asif (Rickshaw)",
      summary: "2 showroom-to-customer deliveries",
      detail: "Model Town & Johar Town drop-offs",
      amount: 3400,
      submittedAt: "1h ago",
      approved: false,
    },
  ],
  recentActivity: [
    {
      id: "act-1",
      label: "Advance for Sheesham Bed Set",
      party: "Mrs. Kamran",
      wallet: "Meezan Bank",
      amount: 45000,
      direction: "in",
      timeLabel: "11:40 AM",
    },
    {
      id: "act-2",
      label: "Daily Kharcha Given",
      party: "Ustad Rashid (Carpenter)",
      wallet: "Shop Till",
      amount: 2500,
      direction: "out",
      timeLabel: "10:15 AM",
    },
    {
      id: "act-3",
      label: "Pass-Through Mattress Order",
      party: "Master MoltyFoam",
      wallet: "JazzCash",
      amount: 32000,
      direction: "out",
      timeLabel: "Yesterday",
    },
  ],
};

const GODOWN_PREVIEW: WorkspacePreviewMetrics = {
  wallets: [
    { id: "w-gd-cash", name: "Workshop Cash", holder: "Munshi Safe", balance: 86500 },
    { id: "w-gd-easy", name: "Easypaisa", holder: "Supervisor", balance: 34200 },
  ],
  toReceive: { total: 42000, partyCount: 2, topParty: "Branch B Transfers" },
  toPay: { total: 112500, partyCount: 4, topParty: "Chenab Timber Yard" },
  nudges: [
    {
      id: "nudge-diesel",
      title: "Generator Diesel refill due",
      subtitle: "Weekly load-shedding fuel estimate",
      estimatedAmount: 4500,
      frequency: "Weekly",
      confirmed: false,
    },
  ],
  approvals: [
    {
      id: "app-carpenter",
      actor: "Ustad Naveed",
      summary: "Completed 4 dining table frames",
      detail: "Raw kikar wood consumed from Lot #14",
      amount: 24000,
      submittedAt: "40m ago",
      approved: false,
    },
  ],
  recentActivity: [
    {
      id: "act-g1",
      label: "Plywood Sheets (18mm)",
      party: "Chenab Timber Yard",
      wallet: "Workshop Cash",
      amount: 38000,
      direction: "out",
      timeLabel: "10:05 AM",
    },
    {
      id: "act-g2",
      label: "Worker Kharcha Batch",
      party: "4 In-House Carpenters",
      wallet: "Workshop Cash",
      amount: 6000,
      direction: "out",
      timeLabel: "9:00 AM",
    },
  ],
};

const HOME_PREVIEW: WorkspacePreviewMetrics = {
  wallets: [
    { id: "w-hm-cash", name: "Home Cash Box", holder: "Shared", balance: 42800 },
    { id: "w-hm-wife", name: "Daily Allowance", holder: "Spouse Wallet", balance: 18500 },
    { id: "w-hm-bank", name: "HBL Family", holder: "Joint Bank", balance: 95000 },
  ],
  toReceive: { total: 15000, partyCount: 1, topParty: "Brother Utility Split" },
  toPay: { total: 24600, partyCount: 2, topParty: "Monthly Rashan Store" },
  nudges: [
    {
      id: "nudge-home-milk",
      title: "Weekly Milk not logged",
      subtitle: "2 liters daily x 7 days at Rs. 200/L",
      estimatedAmount: 2800,
      frequency: "Weekly",
      confirmed: false,
    },
    {
      id: "nudge-feed",
      title: "Hen & Bird Feed refill",
      subtitle: "Last logged 10 days ago",
      estimatedAmount: 1400,
      frequency: "Bi-weekly",
      confirmed: false,
    },
  ],
  approvals: [
    {
      id: "app-groceries",
      actor: "Spouse Wallet",
      summary: "Logged fresh produce & pampers pack",
      detail: "2 receipts attached from local mart",
      amount: 4650,
      submittedAt: "18m ago",
      approved: false,
    },
  ],
  recentActivity: [
    {
      id: "act-h1",
      label: "Monthly Rashan Installment",
      party: "Al-Fatah Mart",
      wallet: "HBL Family",
      amount: 19400,
      direction: "out",
      timeLabel: "Yesterday",
    },
    {
      id: "act-h2",
      label: "Weekly Allowance Top-up",
      party: "Spouse Wallet",
      wallet: "Home Cash Box",
      amount: 10000,
      direction: "transfer",
      timeLabel: "2 days ago",
    },
  ],
};

const PERSONAL_PREVIEW: WorkspacePreviewMetrics = {
  wallets: [
    { id: "w-p-cash", name: "Pocket Cash", holder: "Personal", balance: 21400 },
    { id: "w-p-sada", name: "SadaPay", holder: "Personal Card", balance: 64200 },
  ],
  toReceive: { total: 12000, partyCount: 1, topParty: "Hamza (Friend Loan)" },
  toPay: { total: 4200, partyCount: 1, topParty: "Fiber Internet" },
  nudges: [
    {
      id: "nudge-fuel",
      title: "Weekly Bike / Car Fuel",
      subtitle: "Typical Friday tank top-up",
      estimatedAmount: 3500,
      frequency: "Weekly",
      confirmed: false,
    },
  ],
  approvals: [
    {
      id: "app-personal-sync",
      actor: "Auto-Bill Draft",
      summary: "Cloud backup & mobile package draft",
      detail: "Recurring monthly bundle ready to post",
      amount: 2100,
      submittedAt: "2h ago",
      approved: false,
    },
  ],
  recentActivity: [
    {
      id: "act-p1",
      label: "Coffee with Supplier",
      party: "Local Cafe",
      wallet: "Pocket Cash",
      amount: 1250,
      direction: "out",
      timeLabel: "9:30 AM",
    },
  ],
};

export function createPreviewMetricsForType(
  type: WorkspaceType
): WorkspacePreviewMetrics {
  const source =
    type === "GODOWN"
      ? GODOWN_PREVIEW
      : type === "HOME"
        ? HOME_PREVIEW
        : type === "PERSONAL"
          ? PERSONAL_PREVIEW
          : BUSINESS_PREVIEW;

  return {
    wallets: source.wallets.map((w) => ({ ...w })),
    toReceive: { ...source.toReceive },
    toPay: { ...source.toPay },
    nudges: source.nudges.map((n) => ({ ...n })),
    approvals: source.approvals.map((a) => ({ ...a })),
    recentActivity: source.recentActivity.map((e) => ({ ...e })),
  };
}

const numberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatPKR(amount: number): string {
  const absFormatted = numberFormatter.format(Math.abs(Math.round(amount)));
  return amount < 0 ? `-Rs. ${absFormatted}` : `Rs. ${absFormatted}`;
}
