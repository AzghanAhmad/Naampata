CREATE TABLE "StorePrice" (
  "id" UUID NOT NULL,
  "countryCode" VARCHAR(2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "monthlyMinor" INTEGER NOT NULL,
  "yearlyMinor" INTEGER NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'STORE',
  "savedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedBy" UUID,
  CONSTRAINT "StorePrice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StorePrice_countryCode_key" ON "StorePrice"("countryCode");
