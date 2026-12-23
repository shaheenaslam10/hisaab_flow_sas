-- Sprint 13: Additive, backward-compatible MySQL migration
-- 1. Link fleet driver agreements directly to AssetLease (VEHICLE) for per-vehicle P&L
-- 2. Itemized hybrid partnership components (rentComponent + extraFixedComponent)
-- 3. SalesInvoice reversal/void tracking (status, voidedAt, voidReason)

ALTER TABLE `Agreement`
  ADD COLUMN `assetLeaseId` VARCHAR(191) NULL,
  ADD COLUMN `rentComponent` DECIMAL(14, 2) NULL,
  ADD COLUMN `extraFixedComponent` DECIMAL(14, 2) NULL;

CREATE INDEX `Agreement_assetLeaseId_idx` ON `Agreement`(`assetLeaseId`);

ALTER TABLE `Agreement`
  ADD CONSTRAINT `Agreement_assetLeaseId_fkey`
  FOREIGN KEY (`assetLeaseId`) REFERENCES `AssetLease`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `SalesInvoice`
  ADD COLUMN `status` VARCHAR(191) NOT NULL DEFAULT 'POSTED',
  ADD COLUMN `voidedAt` DATETIME(3) NULL,
  ADD COLUMN `voidReason` TEXT NULL;
