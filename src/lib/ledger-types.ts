import type {
  CategoryKind,
  PartyType,
  TransactionKind,
  TransactionStatus,
  WalletType,
  WorkspaceRole,
  WorkspaceTemplate,
  WorkspaceType,
} from "@/generated/prisma/client";

import type {
  ContributorSummaryData,
  WorkLogItem,
} from "@/lib/agreement-types";
import type { SmartNudgeItem } from "@/lib/plan-types";
import type { LowStockAlertItem } from "@/lib/unit-types";

export type QuickActionId =
  | "log-expense"
  | "record-sale"
  | "transfer-cash"
  | "give-kharcha"
  | "settle-due"
  | "snap-bill";

export interface QuickAddPrefill {
  action?: QuickActionId;
  partyId?: string;
  walletId?: string;
  amount?: string;
  title?: string;
  settleDirection?: "receive" | "pay";
  isCustodianSettlement?: boolean;
}

export interface WalletBalanceItem {
  id: string;
  workspaceId: string;
  ownerUserId: string | null;
  ownerName: string | null;
  name: string;
  type: WalletType;
  isExternalCustodian: boolean;
  openingBalance: string;
  currentBalance: string;
  isActive: boolean;
}

export interface PartyBalanceItem {
  id: string;
  workspaceId: string;
  linkedUserId: string | null;
  name: string;
  phone: string | null;
  type: PartyType;
  openingBalance: string;
  currentBalance: string;
  notes: string | null;
  isActive: boolean;
}

export interface CategoryItem {
  id: string;
  workspaceId: string;
  name: string;
  kind: CategoryKind;
  icon: string | null;
  color: string | null;
  isDefault: boolean;
}

export interface OwesItem {
  id: string;
  source: "PARTY" | "CUSTODIAN_WALLET";
  name: string;
  subtitle: string;
  partyType?: PartyType;
  amount: string;
}

export interface WhoOwesWhomData {
  toReceiveTotal: string;
  toPayTotal: string;
  netPosition: string;
  receivables: OwesItem[];
  payables: OwesItem[];
}

export interface TransactionLineItem {
  id: string;
  walletId: string | null;
  walletName: string | null;
  partyId: string | null;
  partyName: string | null;
  amountDelta: string;
  lineNote: string | null;
}

export interface TransactionItem {
  id: string;
  workspaceId: string;
  kind: TransactionKind;
  status: TransactionStatus;
  totalAmount: string;
  occurredAt: string;
  title: string;
  notes: string | null;
  categoryId: string | null;
  categoryName: string | null;
  partyId: string | null;
  partyName: string | null;
  createdByUserId: string;
  createdByName: string;
  approvedByUserId: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  reversesTransactionId: string | null;
  linkedWorkspaceTransferId?: string | null;
  isReversed: boolean;
  lines: TransactionLineItem[];
}

export interface WorkspaceSummaryData {
  workspace: {
    id: string;
    name: string;
    type: WorkspaceType;
    template: WorkspaceTemplate;
    currency: string;
  };
  permissions: {
    memberRole: WorkspaceRole | null;
    effectiveRole: WorkspaceRole;
    canViewProfit: boolean;
    canApprove: boolean;
    canVoid: boolean;
    canManageWallets: boolean;
    canManageParties: boolean;
    isCustodianScoped: boolean;
    isContributorScoped: boolean;
  };
  wallets: WalletBalanceItem[];
  totalCashOnHand: string;
  custodianFocus: {
    wallets: WalletBalanceItem[];
    netBalance: string;
  } | null;
  whoOwesWhom: WhoOwesWhomData;
  pendingApprovals: TransactionItem[];
  pendingWorkLogs: WorkLogItem[];
  pendingCount: number;
  contributorSummary: ContributorSummaryData | null;
  recentTransactions: TransactionItem[];
  lowStockAlerts: LowStockAlertItem[];
  inProgressUnitsCount: number;
  smartNudges: SmartNudgeItem[];
  upcomingSchedulesCount: number;
  totals: {
    postedIncome: string;
    postedExpense: string;
    postedKharcha: string;
  };
}

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  CASH_HAND: "Cash in Hand",
  BANK: "Bank Account",
  MOBILE_WALLET: "Mobile Wallet",
  SHOP_TILL: "Shop Till",
  CUSTODIAN_EXTERNAL: "External Custodian",
};

export const PARTY_TYPE_LABELS: Record<PartyType, string> = {
  CUSTOMER: "Customer",
  SUPPLIER: "Supplier",
  WORKER: "Worker",
  PARTNER: "Partner",
  DRIVER: "Driver",
  LANDLORD: "Landlord",
  PERSONAL: "Personal",
};

export const TX_KIND_LABELS: Record<TransactionKind, string> = {
  INCOME: "Sale / Income",
  EXPENSE: "Expense",
  TRANSFER: "Transfer",
  ADVANCE_KHARCHA: "Kharcha",
  SETTLEMENT: "Settlement",
  ADJUSTMENT: "Adjustment",
};

const integerFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const decimalFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPKR(value: string | number): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) return "Rs. 0";
  const abs = Math.abs(num);
  const hasCents = Math.round(abs * 100) % 100 !== 0;
  const formatted = hasCents
    ? decimalFormatter.format(abs)
    : integerFormatter.format(Math.round(abs));
  return num < 0 ? `-Rs. ${formatted}` : `Rs. ${formatted}`;
}

export function formatShortDate(
  iso: string,
  locale: "en" | "ur" = "en"
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "ur" ? "ur-PK" : "en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
