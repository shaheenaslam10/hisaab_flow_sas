import type {
  AssetEventType,
  AssetType,
  ScheduleCadence,
  ScheduleKind,
  TransactionKind,
} from "@/generated/prisma/client";

export interface ScheduleItem {
  id: string;
  workspaceId: string;
  title: string;
  kind: ScheduleKind;
  cadence: ScheduleCadence;
  intervalDays: number | null;
  estimatedAmount: string;
  isFlexibleEstimate: boolean;
  defaultWalletId: string | null;
  defaultWalletName: string | null;
  toWalletId: string | null;
  toWalletName: string | null;
  defaultCategoryId: string | null;
  defaultCategoryName: string | null;
  defaultPartyId: string | null;
  defaultPartyName: string | null;
  assetLeaseId: string | null;
  assetLeaseName: string | null;
  nextDueAt: string;
  lastConfirmedAt: string | null;
  snoozedUntil: string | null;
  reminderLeadDays: number;
  notes: string | null;
  isActive: boolean;
  isDue: boolean;
  isOverdue: boolean;
  overdueDays: number;
  isSnoozed: boolean;
}

export interface AssetEventItem {
  id: string;
  workspaceId: string;
  assetLeaseId: string;
  eventType: AssetEventType;
  title: string;
  amount: string;
  occurredAt: string;
  walletId: string | null;
  walletName: string | null;
  partyId: string | null;
  partyName: string | null;
  transactionId: string | null;
  notes: string | null;
  createdByName: string;
  photoUrls: string[];
}

export interface AssetLeaseItem {
  id: string;
  workspaceId: string;
  name: string;
  assetType: AssetType;
  depositAmount: string;
  depositLabel: string | null;
  monthlyRent: string | null;
  landlordPartyId: string | null;
  landlordPartyName: string | null;
  assignedPartyId: string | null;
  assignedPartyName: string | null;
  maintenanceCycleMonths: number | null;
  nextMaintenanceDueAt: string | null;
  leaseRenewalDueAt: string | null;
  notes: string | null;
  isActive: boolean;
  eventCount: number;
  totalUpkeepSpent: string;
  isMaintenanceDueSoon: boolean;
  isRenewalDueSoon: boolean;
}

export interface VehicleLinkedAgreementItem {
  agreementId: string;
  title: string;
  partyName: string;
  settlementCycle: string;
  rateType: string;
  approvedLogCount: number;
  driverIncome: string;
}

export interface VehiclePnlSummary {
  driverIncomeTotal: string;
  vehicleExpenseTotal: string;
  netVehicleProfit: string;
  linkedAgreements: VehicleLinkedAgreementItem[];
}

export interface AssetLeaseDetailItem extends AssetLeaseItem {
  events: AssetEventItem[];
  vehiclePnl?: VehiclePnlSummary | null;
}

export type SmartNudgeType =
  | "SCHEDULE_DUE"
  | "ASSET_MAINTENANCE_DUE"
  | "LOW_STOCK"
  | "SETTLEMENT_DUE"
  | "PENDING_APPROVAL"
  | "CUSTODIAN_BALANCE"
  | "BUDGET_ALERT";

export type SmartNudgePriority = "URGENT" | "ACTION" | "INFO";

export interface SmartNudgeItem {
  id: string;
  type: SmartNudgeType;
  priority: SmartNudgePriority;
  title: string;
  subtitle: string;
  amount?: string;
  entityId?: string;
  meta?: {
    scheduleId?: string;
    cadence?: ScheduleCadence;
    isFlexibleEstimate?: boolean;
    overdueDays?: number;
    assetId?: string;
    unitId?: string;
    agreementId?: string;
  };
}

export interface DraftTransaction {
  kind: TransactionKind;
  title: string;
  totalAmount: string;
  walletId: string | null;
  toWalletId: string | null;
  partyId: string | null;
  categoryId: string | null;
  notes: string | null;
  confidence: number;
  source: "ai" | "smart-local";
}

export const SCHEDULE_CADENCE_LABELS: Record<ScheduleCadence, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  YEARLY: "Yearly",
  CUSTOM_DAYS: "Custom Days",
};

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  SHOP_LEASE: "Shop Lease",
  VEHICLE: "Fleet Vehicle",
  PROPERTY: "Property / Home",
  EQUIPMENT: "Equipment",
};

export const ASSET_EVENT_TYPE_LABELS: Record<AssetEventType, string> = {
  PAGRI_DEPOSIT: "Pagri / Deposit",
  THEKEDAR_RENEWAL: "Thekedar Renewal",
  MAINTENANCE: "Maintenance",
  RENT_PAYMENT: "Rent Payment",
  INSPECTION: "Inspection",
  OTHER: "Other Event",
};
