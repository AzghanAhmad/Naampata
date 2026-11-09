export const COUNTRIES = [
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "GB", name: "United Kingdom" },
  { code: "AU", name: "Australia" },
] as const;

export const COUNTRY_NAME: Record<string, string> = Object.fromEntries(COUNTRIES.map((c) => [c.code, c.name]));

export const BUSINESS_CATEGORIES = [
  "Restaurants",
  "Bakeries",
  "Clothing",
  "Electronics",
  "Pharmacies",
  "Salons",
  "Car repair",
  "Grocery",
] as const;

export const FEATURE_LABELS: Record<string, string> = {
  offer: "Offer",
  event: "Event",
  auction: "Auction",
  request: "Request",
  opportunity: "Opportunity",
  review: "Review",
  chat: "Chat",
  listing: "Listing",
};

/** Cities offered in filters and seeded in mock data. */
export const CITIES = [
  { city: "Austin", countryCode: "US" },
  { city: "Chicago", countryCode: "US" },
  { city: "Denver", countryCode: "US" },
  { city: "Dallas", countryCode: "US" },
  { city: "San Antonio", countryCode: "US" },
  { city: "Boston", countryCode: "US" },
  { city: "Toronto", countryCode: "CA" },
  { city: "Manchester", countryCode: "GB" },
  { city: "Sydney", countryCode: "AU" },
] as const;
