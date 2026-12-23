import type {
  AgreementKind,
  AgreementRateType,
  PartyType,
  SettlementCycle,
  SettlementDirection,
  WorkLogDirection,
  WorkLogStatus,
  WorkLogType,
} from "@/generated/prisma/client";

export interface AgreementSummaryItem {
  id: string;
  workspaceId: string;
  partyId: string;
  partyName: string;
  partyPhone: string | null;
  partyType: PartyType;
  linkedUserId: string | null;
  assetLeaseId: string | null;
  assetLeaseName: string | null;
  title: string;
  scopeLabel: string | null;
  kind: AgreementKind;
  settlementCycle: SettlementCycle;
  hasKharchaAccount: boolean;
  rateType: AgreementRateType;
  fixedAmount: string | null;
  rentComponent: string | null;
  extraFixedComponent: string | null;
  profitSharePct: string | null;
  notes: string | null;
  isActive: boolean;
  unsettledApprovedCount: number;
  pendingCount: number;
  unsettledApprovedTotal: string;
  livePartyBalance: string;
  createdAt: string;
}

export interface WorkLogItem {
  id: string;
  workspaceId: string;
  agreementId: string;
  agreementTitle: string;
  agreementKind: AgreementKind;
  partyId: string;
  partyName: string;
  unitId: string | null;
  unitCode: string | null;
  unitTitle: string | null;
  logType: WorkLogType;
  direction: WorkLogDirection;
  status: WorkLogStatus;
  occurredAt: string;
  title: string;
  quantity: string;
  grossAmount: string;
  deductionAmount: string;
  payableAmount: string;
  addCostToUnit: boolean;
  notes: string | null;
  submittedByUserId: string;
  submittedByName: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  linkedUnitCostId: string | null;
  approvalTransactionId: string | null;
  settlementId: string | null;
  photoUrls: string[];
  createdAt: string;
}

export interface SettlementPreviewData {
  agreement: AgreementSummaryItem;
  periodStart: string | null;
  periodEnd: string;
  unsettledLogs: WorkLogItem[];
  approvedLogsTotal: string;
  kharchaGivenInPeriod: string;
  livePartyBalance: string;
  recommendedDirection: SettlementDirection;
  recommendedNetAmount: string;
}

export interface ContributorUnitOption {
  id: string;
  code: string;
  title: string;
}

export interface ContributorSummaryData {
  partyId: string | null;
  partyName: string | null;
  agreements: AgreementSummaryItem[];
  approvedEarnings: string;
  kharchaTaken: string;
  netPendingBalance: string; // Negative = shop owes contributor, Positive = contributor owes shop
  recentLogs: WorkLogItem[];
  availableUnits?: ContributorUnitOption[];
}

export const AGREEMENT_KIND_LABELS: Record<AgreementKind, string> = {
  IN_HOUSE_WORKER: "In-House Staff",
  ON_DEMAND_TEAM: "On-Demand Team",
  ASSOCIATED_TEAM: "Associated Team",
  FLEET_DRIVER: "Fleet Driver",
  PARTNER_UNIT_SPLIT: "Unit Profit Partner",
  PARTNER_BRANCH_SPLIT: "Branch Split Partner",
};

export const SETTLEMENT_CYCLE_LABELS: Record<SettlementCycle, string> = {
  ON_DEMAND: "On Demand",
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
};

export const RATE_TYPE_LABELS: Record<AgreementRateType, string> = {
  PER_PIECE: "Per Piece / Job",
  FIXED_DAILY: "Fixed Daily",
  FIXED_MONTHLY: "Fixed Monthly",
  PERCENT_PROFIT: "% Net Profit",
  HYBRID_RENT_PLUS_SPLIT: "Fixed + % Profit",
};

export const WORK_LOG_TYPE_LABELS: Record<WorkLogType, string> = {
  WORK_PIECE: "Work / Piece",
  FLEET_TRIP: "Fleet Run / Trip",
  PROFIT_SHARE: "Profit Share",
  FIXED_CYCLE_FEE: "Cycle Fee / Rent",
};

export const WORK_LOG_STATUS_LABELS: Record<WorkLogStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SETTLED: "Settled",
};
