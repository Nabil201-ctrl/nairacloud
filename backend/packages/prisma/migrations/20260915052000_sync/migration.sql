-- Add referral columns and tables missing from initial migration

ALTER TABLE "User" ADD COLUMN "referredByUserId" TEXT;

CREATE TABLE "Referral" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'PENDING',
    "totalEarnedNgn" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Referral_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Referral_userId_key" UNIQUE ("userId"),
    CONSTRAINT "Referral_code_key" UNIQUE ("code"),
    CONSTRAINT "Referral_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ReferralHistory" (
    "id" TEXT NOT NULL,
    "referralId" TEXT NOT NULL,
    "referredUserId" TEXT,
    "amountNgn" INTEGER NOT NULL,
    "status" "ReferralStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReferralHistory_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReferralHistory_referralId_fkey" FOREIGN KEY ("referralId") REFERENCES "Referral"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "Referral_userId_idx" ON "Referral"("userId");
CREATE INDEX "Referral_code_idx" ON "Referral"("code");
CREATE INDEX "ReferralHistory_referralId_idx" ON "ReferralHistory"("referralId");

ALTER TABLE "User" ADD CONSTRAINT "User_referredByUserId_fkey" FOREIGN KEY ("referredByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "User_referredByUserId_idx" ON "User"("referredByUserId");
