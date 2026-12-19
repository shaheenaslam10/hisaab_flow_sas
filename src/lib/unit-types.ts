import type {
  AttachmentEntityType,
  UnitCostType,
  UnitMode,
  UnitStatus,
} from "@/generated/prisma/client";

export interface AttachmentItem {
  id: string;
  workspaceId: string;
  entityType: AttachmentEntityType;
  entityId: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  caption: string | null;
  uploadedByUserId: string;
  createdAt: string;
}

export interface UnitCostItem {
  id: string;
  unitId: string;
  costType: UnitCostType;
  label: string;
  amount: string;
  occurredAt: string;
  paidByWalletId: string | null;
  paidByWalletName: string | null;
  partyId: string | null;
  partyName: string | null;
  transactionId: string | null;
  createdByName: string;
}

export interface UnitSummaryItem {
  id: string;
  workspaceId: string;
  code: string;
  title: string;
  description: string | null;
  mode: UnitMode;
  status: UnitStatus;
  quantity: string;
  unitOfMeasure: string;
  lowStockThreshold: string | null;
  isLowStock: boolean;
  supplierPartyId: string | null;
  supplierPartyName: string | null;
  customerPartyId: string | null;
  customerPartyName: string | null;
  expectedSalePrice: string | null;
  actualSalePrice: string | null;
  soldAt: string | null;
  costLayerCount: number;
  totalCost: string | null;
  expectedMargin: string | null;
  netProfit: string | null;
  coverPhotoUrl: string | null;
  createdAt: string;
}

export interface UnitDetailItem extends UnitSummaryItem {
  costs: UnitCostItem[];
  attachments: AttachmentItem[];
}

export interface LowStockAlertItem {
  id: string;
  code: string;
  title: string;
  quantity: string;
  unitOfMeasure: string;
  lowStockThreshold: string;
}

export const UNIT_MODE_LABELS: Record<UnitMode, string> = {
  STOCK: "Ready Stock",
  REFURBISH: "Refurbish",
  MANUFACTURED: "Manufactured",
  PASS_THROUGH: "Pass-Through",
  RAW_MATERIAL: "Raw Material",
};

export const UNIT_STATUS_LABELS: Record<UnitStatus, string> = {
  DRAFT: "Draft",
  IN_PROGRESS: "In Progress",
  READY: "Ready",
  BOOKED: "Booked",
  SOLD: "Sold",
  ARCHIVED: "Archived",
};

export const UNIT_COST_TYPE_LABELS: Record<UnitCostType, string> = {
  PURCHASE: "Purchase",
  REPAIR: "Repair",
  POLISH: "Polish",
  MIRROR: "Mirror",
  FITTINGS: "Fittings & Locks",
  TRANSPORT: "Transport",
  RAW_MATERIAL: "Raw Material",
  PASS_THROUGH_SOURCE: "Pass-Through Source",
  OTHER: "Other",
};
