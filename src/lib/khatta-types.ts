import type {
  PartyType,
  SettlementDirection,
  TransactionKind,
} from "@/generated/prisma/client";

export interface KhattaEntryDTO {
  id: string;
  transactionId: string;
  occurredAt: string;
  title: string;
  kind: TransactionKind;
  lineNote: string | null;
  unitCode: string | null;
  /** Positive delta (increases what party owes workspace / receivable) */
  debit: string;
  /** Negative delta magnitude (increases what workspace owes party / payable) */
  credit: string;
  /** Signed running balance: >0 party owes workspace, <0 workspace owes party */
  runningBalance: string;
}

export interface KhattaSettlementDTO {
  id: string;
  agreementId: string;
  agreementTitle: string;
  settledAt: string;
  approvedLogsTotal: string;
  kharchaDeducted: string;
  netPaidAmount: string;
  direction: SettlementDirection;
  notes: string | null;
}

export interface PartyStatementDTO {
  workspaceName: string;
  currency: string;
  from: string | null;
  to: string | null;
  party: {
    id: string;
    name: string;
    phone: string | null;
    type: PartyType;
    notes: string | null;
  };
  openingBalanceBeforeRange: string;
  totalDebits: string;
  totalCredits: string;
  closingBalance: string;
  entries: KhattaEntryDTO[];
  recentSettlements: KhattaSettlementDTO[];
}

export interface ReportCategoryBreakdownItem {
  categoryId: string | null;
  categoryName: string;
  kind: "INCOME" | "EXPENSE" | "KHARCHA";
  totalAmount: string;
  sharePct: number;
  txCount: number;
}

export interface MemberSpendingItem {
  userId: string;
  userName: string;
  totalSpent: string;
  txCount: number;
  sharePct: number;
}

export interface WorkspaceReportSummaryDTO {
  from: string | null;
  to: string | null;
  currency: string;
  canViewProfit: boolean;
  totalIncome: string;
  totalExpense: string;
  totalKharcha: string;
  netCashflow: string;
  unitsSoldCount: number;
  unitsRevenue: string;
  unitsTotalCost: string | null;
  unitsNetProfit: string | null;
  categoryBreakdown: ReportCategoryBreakdownItem[];
  memberSpending: MemberSpendingItem[];
  walletSnapshot: Array<{
    id: string;
    name: string;
    isExternalCustodian: boolean;
    currentBalance: string;
  }>;
}

export interface AuditLogItemDTO {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  actorEmail: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}
