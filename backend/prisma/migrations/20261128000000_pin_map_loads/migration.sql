-- CreateTable
CREATE TABLE "PinMapLoad" (
    "userId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PinMapLoad_pkey" PRIMARY KEY ("userId","day")
);

-- AddForeignKey
ALTER TABLE "PinMapLoad" ADD CONSTRAINT "PinMapLoad_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

