-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "linkedWorkspaceTransferId" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_linkedWorkspaceTransferId_idx" ON "Transaction"("linkedWorkspaceTransferId");
