# Database Schema — HisaabFlow

> Status: **Sprint 16 Complete (Multi-Select Registration UX + Free-Launch / Freemium Billing Engine + Owner VIP/Comp Accounts + Direct Admin Account Creator)**
> Engine: MySQL via Prisma 7.10.1 (`prisma/schema.prisma`, `prisma.config.ts`, `@prisma/adapter-mariadb`). Money uses `@db.Decimal(14, 2)`, qty `@db.Decimal(12, 2)`, pct `@db.Decimal(5, 2)`.

## Platform access

PlatformAdmin stores the administrator email, password hash, enabled state and sign-in lockout. PlatformSession holds a hashed eight-hour session token. PlatformAudit records administrator actions separately from workspace audits. The platform tables have no membership or ownership relationship to client users. The same email can exist once in each account table. The former User.isSuperAdmin column is ignored for compatibility with older databases.

## Enums
- `TenantPlan`: `FREE` | `PRO` | `ENTERPRISE`
- `WorkspaceType`: `BUSINESS` | `BRANCH` | `GODOWN` | `HOME` | `PERSONAL`
- `WorkspaceTemplate`: `FURNITURE_SHOP` | `HOME_HOUSEHOLD` | `RETAIL_GENERAL` | `WORKSHOP_FLEET` | `CUSTOM`
- `WorkspaceRole`: `PRIMARY_OWNER` | `CO_OWNER` | `PARTNER` | `MANAGER` | `SALESMAN` | `CUSTODIAN` | `CONTRIBUTOR`
- `WalletType`: `CASH_HAND` | `BANK` | `MOBILE_WALLET` | `SHOP_TILL` | `CUSTODIAN_EXTERNAL`
- `PartyType`: `CUSTOMER` | `SUPPLIER` | `WORKER` | `PARTNER` | `DRIVER` | `LANDLORD` | `PERSONAL`
- `CategoryKind`: `INCOME` | `EXPENSE` | `KHARCHA` | `CAPITAL`
- `TransactionKind`: `INCOME` | `EXPENSE` | `TRANSFER` | `ADVANCE_KHARCHA` | `SETTLEMENT` | `ADJUSTMENT`
- `TransactionStatus`: `POSTED` | `PENDING` | `VOIDED`
- `UnitMode`: `STOCK` | `REFURBISH` | `MANUFACTURED` | `PASS_THROUGH` | `RAW_MATERIAL`
- `UnitStatus`: `DRAFT` | `IN_PROGRESS` | `READY` | `BOOKED` | `SOLD` | `ARCHIVED`
- `UnitCostType`: `PURCHASE` | `REPAIR` | `POLISH` | `MIRROR` | `FITTINGS` | `TRANSPORT` | `RAW_MATERIAL` | `PASS_THROUGH_SOURCE` | `OTHER`
- `AttachmentEntityType`: `UNIT` | `UNIT_COST` | `TRANSACTION` | `PARTY` | `WORK_LOG` | `ASSET_EVENT`
- `AgreementKind`: `IN_HOUSE_WORKER` | `ON_DEMAND_TEAM` | `ASSOCIATED_TEAM` | `FLEET_DRIVER` | `PARTNER_UNIT_SPLIT` | `PARTNER_BRANCH_SPLIT`
- `SettlementCycle`: `ON_DEMAND` | `DAILY` | `WEEKLY` | `MONTHLY`
- `AgreementRateType`: `PER_PIECE` | `FIXED_DAILY` | `FIXED_MONTHLY` | `PERCENT_PROFIT` | `HYBRID_RENT_PLUS_SPLIT`
- `WorkLogType`: `WORK_PIECE` | `FLEET_TRIP` | `PROFIT_SHARE` | `FIXED_CYCLE_FEE`
- `WorkLogDirection`: `WORKSPACE_OWES_PARTY` | `PARTY_OWES_WORKSPACE`
- `WorkLogStatus`: `PENDING` | `APPROVED` | `REJECTED` | `SETTLED`
- `SettlementDirection`: `WORKSPACE_PAID_PARTY` | `PARTY_PAID_WORKSPACE`
- `ScheduleKind`: `EXPENSE` | `INCOME` | `TRANSFER`
- `ScheduleCadence`: `DAILY` | `WEEKLY` | `MONTHLY` | `YEARLY` | `CUSTOM_DAYS`
- `AssetType`: `SHOP_LEASE` | `VEHICLE` | `PROPERTY` | `EQUIPMENT`
- `AssetEventType`: `PAGRI_DEPOSIT` | `THEKEDAR_RENEWAL` | `MAINTENANCE` | `RENT_PAYMENT` | `INSPECTION` | `OTHER`
- `MonetizationMode`: `FREE_LAUNCH` | `FREEMIUM`
- `SubscriptionStatus`: `FREE` | `TRIAL` | `ACTIVE` | `PAST_DUE` | `EXPIRED`
- `BillingCycle`: `MONTHLY` | `YEARLY`
- `PaymentMethod`: `JAZZCASH` | `EASYPAISA` | `BANK_TRANSFER` | `CASH` | `MANUAL_ADMIN`
- `SubscriptionPaymentStatus`: `PENDING` | `APPROVED` | `REJECTED`

## Active Models

| Model | Key Columns | Relations & Constraints |
| :--- | :--- | :--- |
| `User` | `id`, `name`, `phone?` (unique), `email?` (unique), `passwordHash`, `preferredLocale` (`"en"`/`"ur"`), `isActive`, `deletedAt?`, timestamps | Has many `Session`, `Tenant`, `WorkspaceMember`, `AuditLog`, `Wallet`, `Party`, `Transaction`, `UnitCost`, `Attachment`, `WorkLog`, `Settlement`, `AssetEvent` |
| `Session` | `id`, `tokenHash` (unique), `userId`, `expiresAt`, `userAgent?`, `createdAt` | Belongs to `User` (cascade); indexes on `userId`, `expiresAt` |
| `Tenant` | `id`, `name`, `plan`, `ownerUserId`, `isSuspended`, `aiMonthlyQuota`, `aiCallsUsed`, `aiQuotaResetAt`, `subscriptionStatus`, `billingCycle?`, `currentPeriodStart?`, `currentPeriodEnd?`, `graceEndsAt?`, `trialEndsAt?`, `isCompFree`, `compPlan?`, `compNote?`, `compExpiresAt?`, `deletedAt?`, timestamps | Belongs to `User`; has many `Workspace`, `AuditLog`, `SubscriptionPayment` |
| `Workspace` | `id`, `tenantId`, `name`, `type`, `template`, `currency` (`"PKR"`), `enabledModules?` (`Json`), `isActive`, `deletedAt?`, timestamps | Belongs to `Tenant`; owns all workspace-scoped models (`RecurringSchedule`, `AssetLease`, `AssetEvent`, etc.) |
| `WorkspaceMember` | `id`, `workspaceId`, `userId`, `role`, `scopeNote?`, `canViewProfit`, `isActive`, `deletedAt?`, timestamps | `@@unique([workspaceId, userId])`; index on `userId` |
| `AuditLog` | `id`, `tenantId`, `workspaceId?`, `actorUserId`, `action`, `entityType`, `entityId`, `metadata` (`Json`), `createdAt` | Append-only; indexes on `(tenantId, createdAt)`, `(workspaceId, createdAt)`, `actorUserId` |
| `Wallet` | `id`, `workspaceId`, `ownerUserId?`, `name`, `type`, `isExternalCustodian`, `openingBalance`, `isActive`, `deletedAt?`, timestamps | Linked to `TransactionLine`, `UnitCost`, `RecurringSchedule` (default/to), `AssetEvent` |
| `Party` | `id`, `workspaceId`, `linkedUserId?`, `name`, `phone?`, `type`, `openingBalance` (`+` recv, `-` pay), `notes?`, `isActive`, `deletedAt?`, timestamps | Linked to `Transaction`, `Unit`, `UnitCost`, `Agreement`, `WorkLog`, `Settlement`, `RecurringSchedule`, `AssetLease`, `AssetEvent` |
| `Category` | `id`, `workspaceId`, `name`, `kind`, `icon?`, `color?`, `isDefault`, `deletedAt?`, timestamps | Belongs to `Workspace`; linked to `Transaction`, `RecurringSchedule` |
| `Transaction` | `id`, `workspaceId`, `kind`, `status`, `totalAmount`, `occurredAt`, `title`, `notes?`, `categoryId?`, `partyId?`, `clientRequestId?`, `linkedWorkspaceTransferId?`, `createdByUserId`, `approvedByUserId?`, `approvedAt?`, `reversesTransactionId?` (unique), timestamps | Immutable; `@@unique([workspaceId, clientRequestId])` for offline idempotency; `@@index([linkedWorkspaceTransferId])` for paired cross-workspace transfers; linked to `TransactionLine`, `UnitCost`, `WorkLog`, `Settlement`, `AssetEvent` |
| `TransactionLine` | `id`, `transactionId`, `walletId?`, `partyId?`, `amountDelta`, `lineNote?` | Belongs to `Transaction` (cascade); XOR `Wallet` or `Party` |
| `Unit` | `id`, `workspaceId`, `code`, `title`, `description?`, `mode`, `status`, `quantity`, `unitOfMeasure`, `lowStockThreshold?`, `supplierPartyId?`, `customerPartyId?`, `expectedSalePrice?`, `actualSalePrice?`, `soldAt?`, `deletedAt?`, timestamps | `@@unique([workspaceId, code])`; has many `UnitCost`, `WorkLog` |
| `UnitCost` | `id`, `unitId`, `workspaceId`, `costType`, `label`, `amount`, `occurredAt`, `paidByWalletId?`, `partyId?`, `transactionId?`, `createdByUserId`, `createdAt` | Belongs to `Unit` (cascade), optional `Wallet`/`Party`/`Transaction` |
| `Attachment` | `id`, `workspaceId`, `entityType`, `entityId`, `url`, `mimeType`, `sizeBytes`, `caption?`, `uploadedByUserId`, `createdAt` | Polymorphic media (`UNIT`, `UNIT_COST`, `TRANSACTION`, `PARTY`, `WORK_LOG`, `ASSET_EVENT`) |
| `Agreement` | `id`, `workspaceId`, `partyId`, `assetLeaseId?`, `title`, `scopeLabel?`, `kind`, `settlementCycle`, `hasKharchaAccount`, `rateType`, `fixedAmount?`, `rentComponent?`, `extraFixedComponent?`, `profitSharePct?`, `notes?`, `isActive`, `deletedAt?`, timestamps | Belongs to `Workspace`, `Party`, optional `AssetLease` (`VEHICLE` P&L); has many `WorkLog`, `Settlement` |
| `WorkLog` | `id`, `workspaceId`, `agreementId`, `partyId`, `unitId?`, `logType`, `direction`, `status`, `occurredAt`, `title`, `quantity`, `grossAmount`, `deductionAmount`, `payableAmount`, `addCostToUnit`, `notes?`, `submittedByUserId`, `reviewedByUserId?`, `reviewedAt?`, `rejectionReason?`, `linkedUnitCostId?`, `approvalTransactionId?`, `settlementId?`, timestamps | Belongs to `Agreement` (cascade), `Party`, optional `Unit`/`UnitCost`/`Transaction`/`Settlement` |
| `Settlement` | `id`, `workspaceId`, `agreementId`, `partyId`, `periodStart?`, `periodEnd?`, `approvedLogsTotal`, `kharchaDeducted`, `netPaidAmount`, `direction`, `transactionId?`, `notes?`, `settledByUserId`, `settledAt`, `createdAt` | Belongs to `Agreement`, `Party`, optional `Transaction`; links settled `WorkLog`s |
| `RecurringSchedule` | `id`, `workspaceId`, `title`, `kind`, `cadence`, `intervalDays?`, `estimatedAmount`, `isFlexibleEstimate`, `defaultWalletId?`, `toWalletId?`, `defaultCategoryId?`, `defaultPartyId?`, `assetLeaseId?`, `nextDueAt`, `lastConfirmedAt?`, `snoozedUntil?`, `reminderLeadDays`, `notes?`, `isActive`, `deletedAt?`, timestamps | Flexible recurring expenses/transfers with 1-tap confirm & snooze |
| `AssetLease` | `id`, `workspaceId`, `name`, `assetType`, `depositAmount`, `depositLabel?`, `monthlyRent?`, `landlordPartyId?`, `assignedPartyId?`, `maintenanceCycleMonths?`, `nextMaintenanceDueAt?`, `leaseRenewalDueAt?`, `notes?`, `isActive`, `deletedAt?`, timestamps | Tracks pagri, rent, vehicles & upkeep; has many `AssetEvent`, `RecurringSchedule` |
| `AssetEvent` | `id`, `workspaceId`, `assetLeaseId`, `eventType`, `title`, `amount`, `occurredAt`, `walletId?`, `partyId?`, `transactionId?`, `notes?`, `createdByUserId`, `createdAt` | Belongs to `AssetLease` (cascade), optional `Wallet`/`Party`/`Transaction`; photos via `Attachment` (`ASSET_EVENT`) |
| `IndustryTemplate` | `id`, `code` (unique), `name`, `description`, `icon`, `defaultWorkspaceType`, `defaultCategories` (`Json`), `defaultModules?` (`Json`), `isActive`, timestamps | Global Super Admin managed templates applied non-destructively to workspaces |
| `CategoryBudget` | `id`, `workspaceId`, `categoryId`, `monthlyLimit`, `alertThresholdPct` (default `80`), timestamps | `@@unique([workspaceId, categoryId])`; powers monthly budget bars, Smart Nudges & Morning Digest |
| `WorkspaceInvite` | `id`, `token` (unique), `workspaceId`, `role`, `canViewProfit`, `autoCreateCustodianWallet`, `walletName?`, `inviteeLabel?`, `createdById`, `expiresAt`, `acceptedAt?`, `acceptedById?`, `createdAt` | 7-day 1-tap WhatsApp invite links with optional auto-custodian wallet creation on join |
| `SalesInvoice` | `id`, `workspaceId`, `invoiceNumber`, `status` (`"POSTED"`/`"VOIDED"`), `voidedAt?`, `voidReason?`, `partyId?`, `customerName?`, `customerPhone?`, `subtotal`, `discountAmount`, `totalAmount`, `paidAmount`, `dueAmount`, `notes?`, `transactionId?`, `issuedAt`, `createdById`, timestamps | `@@unique([workspaceId, invoiceNumber])`; multi-item branded bills linked atomically to double-entry ledger & stock with safe `voidSalesInvoice` restoration |
| `SalesInvoiceItem` | `id`, `invoiceId`, `unitId?`, `description`, `quantity` (`Decimal(12,3)`), `unitPrice`, `unitCost`, `lineTotal` | Belongs to `SalesInvoice` (cascade) and optional `Unit` (proportional COGS stored per line) |
| `PlatformBillingConfig` | `id` (`"default"`), `monetizationMode` (`FREE_LAUNCH` default), `trialDays` (`14`), `graceDays` (`7`), `jazzcashTitle?`, `jazzcashNumber?`, `easypaisaTitle?`, `easypaisaNumber?`, `bankName?`, `bankTitle?`, `bankIban?`, `supportWhatsapp?`, timestamps | Singleton platform billing & Pakistan payment channel configuration |
| `PlanConfig` | `id`, `plan` (unique), `displayName`, `displayNameUr`, `monthlyPricePkr`, `yearlyPricePkr`, `maxWorkspaces`, `maxMembers`, `featureFlags?` (`Json`), `isActive`, timestamps | Live-editable PKR pricing, workspace/member caps & Pro feature flags (`FREE`/`PRO`/`ENTERPRISE`) |
| `SubscriptionPayment` | `id`, `tenantId`, `requestedPlan`, `billingCycle`, `amountPkr`, `paymentMethod`, `transactionRef`, `proofImagePath?`, `status`, `reviewedByAdminId?`, `reviewedAt?`, `reviewNote?`, `periodStart?`, `periodEnd?`, `receiptNumber?` (unique), `submittedByUserId`, timestamps | Manual JazzCash/EasyPaisa/Bank payment proofs with private storage & `FOR UPDATE`-locked approval |
