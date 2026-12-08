-- GeoNames import support (Rulebook 4.4.2.1): ids, population and search names. Additive only; nothing is dropped.
ALTER TABLE "Country" ADD COLUMN "geonameId" INTEGER, ADD COLUMN "population" BIGINT;
ALTER TABLE "Region" ADD COLUMN "geonameId" INTEGER, ADD COLUMN "admin1Code" VARCHAR(20), ADD COLUMN "asciiName" TEXT;
ALTER TABLE "City"
  ADD COLUMN "geonameId" INTEGER,
  ADD COLUMN "population" INTEGER,
  ADD COLUMN "asciiName" TEXT,
  ADD COLUMN "alternateNames" TEXT,
  ADD COLUMN "admin2Code" VARCHAR(80),
  ADD COLUMN "districtName" TEXT;

CREATE UNIQUE INDEX "Country_geonameId_key" ON "Country"("geonameId");
CREATE UNIQUE INDEX "Region_geonameId_key" ON "Region"("geonameId");
CREATE UNIQUE INDEX "City_geonameId_key" ON "City"("geonameId");
CREATE INDEX "City_countryCode_population_idx" ON "City"("countryCode", "population");
