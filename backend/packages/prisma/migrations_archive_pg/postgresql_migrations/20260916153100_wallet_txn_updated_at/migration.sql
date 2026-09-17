-- AlterTable
ALTER TABLE "WalletTransaction" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WalletTransaction_status_createdAt_idx" ON "WalletTransaction"("status", "createdAt");
