-- Offer reach scope: national = one country, international = chosen countries (empty = worldwide), local city may be typed.
ALTER TABLE "Listing" ADD COLUMN "reachCountries" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Listing" ADD COLUMN "reachCityOther" TEXT;
