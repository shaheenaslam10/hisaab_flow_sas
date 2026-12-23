-- AlterTable
ALTER TABLE `Tenant` ADD COLUMN `billingCycle` ENUM('MONTHLY', 'YEARLY') NULL,
    ADD COLUMN `compExpiresAt` DATETIME(3) NULL,
    ADD COLUMN `compNote` TEXT NULL,
    ADD COLUMN `compPlan` ENUM('FREE', 'PRO', 'ENTERPRISE') NULL,
    ADD COLUMN `currentPeriodEnd` DATETIME(3) NULL,
    ADD COLUMN `currentPeriodStart` DATETIME(3) NULL,
    ADD COLUMN `graceEndsAt` DATETIME(3) NULL,
    ADD COLUMN `isCompFree` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `subscriptionStatus` ENUM('FREE', 'TRIAL', 'ACTIVE', 'PAST_DUE', 'EXPIRED') NOT NULL DEFAULT 'FREE',
    ADD COLUMN `trialEndsAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `PlatformBillingConfig` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'default',
    `monetizationMode` ENUM('FREE_LAUNCH', 'FREEMIUM') NOT NULL DEFAULT 'FREE_LAUNCH',
    `trialDays` INTEGER NOT NULL DEFAULT 14,
    `graceDays` INTEGER NOT NULL DEFAULT 7,
    `jazzcashTitle` VARCHAR(191) NULL,
    `jazzcashNumber` VARCHAR(191) NULL,
    `easypaisaTitle` VARCHAR(191) NULL,
    `easypaisaNumber` VARCHAR(191) NULL,
    `bankName` VARCHAR(191) NULL,
    `bankTitle` VARCHAR(191) NULL,
    `bankIban` VARCHAR(191) NULL,
    `supportWhatsapp` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PlanConfig` (
    `id` VARCHAR(191) NOT NULL,
    `plan` ENUM('FREE', 'PRO', 'ENTERPRISE') NOT NULL,
    `displayName` VARCHAR(191) NOT NULL,
    `displayNameUr` VARCHAR(191) NOT NULL,
    `monthlyPricePkr` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `yearlyPricePkr` DECIMAL(12, 2) NOT NULL DEFAULT 0,
    `maxWorkspaces` INTEGER NOT NULL,
    `maxMembers` INTEGER NOT NULL,
    `featureFlags` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PlanConfig_plan_key`(`plan`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SubscriptionPayment` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `requestedPlan` ENUM('FREE', 'PRO', 'ENTERPRISE') NOT NULL,
    `billingCycle` ENUM('MONTHLY', 'YEARLY') NOT NULL,
    `amountPkr` DECIMAL(12, 2) NOT NULL,
    `paymentMethod` ENUM('JAZZCASH', 'EASYPAISA', 'BANK_TRANSFER', 'CASH', 'MANUAL_ADMIN') NOT NULL,
    `transactionRef` VARCHAR(191) NOT NULL,
    `proofImagePath` TEXT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `submittedByUserId` VARCHAR(191) NOT NULL,
    `reviewedByAdminId` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewNote` TEXT NULL,
    `periodStart` DATETIME(3) NULL,
    `periodEnd` DATETIME(3) NULL,
    `receiptNumber` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SubscriptionPayment_receiptNumber_key`(`receiptNumber`),
    INDEX `SubscriptionPayment_tenantId_status_idx`(`tenantId`, `status`),
    INDEX `SubscriptionPayment_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `SubscriptionPayment_transactionRef_idx`(`transactionRef`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `SubscriptionPayment` ADD CONSTRAINT `SubscriptionPayment_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SubscriptionPayment` ADD CONSTRAINT `SubscriptionPayment_submittedByUserId_fkey` FOREIGN KEY (`submittedByUserId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SubscriptionPayment` ADD CONSTRAINT `SubscriptionPayment_reviewedByAdminId_fkey` FOREIGN KEY (`reviewedByAdminId`) REFERENCES `PlatformAdmin`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
