-- CreateEnum
CREATE TYPE "PhoneReportReason" AS ENUM ('WRONG_NUMBER', 'NOT_THIS_BUSINESS', 'SPAM_OR_SCAM', 'OTHER');

-- CreateEnum
CREATE TYPE "PhoneHideStatus" AS ENUM ('HIDDEN_AUTO', 'CONFIRMED_HIDDEN', 'RESTORED');

-- CreateTable
CREATE TABLE "PhoneNumberReport" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "reporterId" UUID,
    "reporterKeyHash" TEXT NOT NULL,
    "reason" "PhoneReportReason" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhoneNumberReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhoneNumberHide" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "status" "PhoneHideStatus" NOT NULL,
    "hiddenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedById" UUID,
    "decidedAt" TIMESTAMP(3),
    "reason" TEXT,

    CONSTRAINT "PhoneNumberHide_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PhoneNumberReport_businessId_number_createdAt_idx" ON "PhoneNumberReport"("businessId", "number", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneNumberReport_businessId_number_reporterKeyHash_key" ON "PhoneNumberReport"("businessId", "number", "reporterKeyHash");

-- CreateIndex
CREATE INDEX "PhoneNumberHide_status_idx" ON "PhoneNumberHide"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PhoneNumberHide_businessId_number_key" ON "PhoneNumberHide"("businessId", "number");

-- AddForeignKey
ALTER TABLE "PhoneNumberReport" ADD CONSTRAINT "PhoneNumberReport_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhoneNumberHide" ADD CONSTRAINT "PhoneNumberHide_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;
