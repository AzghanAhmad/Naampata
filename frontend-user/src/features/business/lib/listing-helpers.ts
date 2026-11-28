import type { BadgeTone } from "@/components/ui";
import type { ListingState, OperatingMode, PriceRange, ServiceArea } from "@/types/listing";
import type { ItemBase, ItemState } from "@/types/item";
import type { OwnerListing } from "@/services/business.service";

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");

/** Public profile URL: the permanent stored path, /{country}/{city}/{slug}-{code} (BL 3.15.3). */
export function publicListingHref(l: Pick<OwnerListing, "slug" | "code" | "address" | "urlPath">) {
  return l.urlPath ?? `/${l.address.countryCode.toLowerCase()}/${slugify(l.address.cityName)}/${l.slug}-${l.code}`;
}

export const LISTING_STATE: Record<ListingState, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  PENDING: { label: "Pending", tone: "warning" },
  LIVE: { label: "Live", tone: "success" },
  DEACTIVATED: { label: "Deactivated", tone: "neutral" },
  SUSPENDED: { label: "Suspended", tone: "danger" },
  DORMANT: { label: "Dormant", tone: "neutral" },
  DELETED: { label: "Deleted", tone: "danger" },
};

export const OPERATING_MODES: { value: OperatingMode; label: string }[] = [
  { value: "PHYSICAL", label: "Physical location" },
  { value: "HOME_BASED", label: "Home-based" },
  { value: "ONLINE", label: "Online / digital only" },
  { value: "AT_CUSTOMER", label: "At the customer's location" },
  { value: "MOBILE_UNIT", label: "Mobile unit" },
];

export const PRICE_RANGES: { value: PriceRange; label: string }[] = [
  { value: "BUDGET", label: "Budget" },
  { value: "MID_RANGE", label: "Mid-range" },
  { value: "PREMIUM", label: "Premium" },
  { value: "LUXURY", label: "Luxury" },
];

export const EMPLOYEE_OPTIONS = ["Just me", "2–5", "6–10", "11–25", "26–50", "51–100", "101–250", "251–500", "501–1,000", "1,000+", "Prefer not to say"];

/** BL Step 15 options. */
export const OFFERING_TYPES = ["Physical products", "Digital products", "In-person services", "Remote services", "Rentals", "Bookings and appointments", "Events, classes and experiences", "Subscriptions and memberships"];
/** BL Step 16 multi-select groups; all feed the How they work filter (BL 4.16.3). */
export const WORK_MODE_GROUPS: { group: string; options: string[] }[] = [
  { group: "Production", options: ["Manufacturer", "Assembler", "Fabricator", "Handmade", "Farmer / grower", "Mining & extraction", "Contract manufacturer", "Private-label producer"] },
  { group: "Sales & distribution", options: ["Retailer", "Wholesaler", "Distributor", "Importer", "Exporter", "Authorised dealer", "Reseller"] },
  { group: "Agents & platforms", options: ["Broker", "Agent / representative", "Auctioneer", "Commission agent", "Marketplace operator"] },
  { group: "Franchise", options: ["Franchisor", "Franchisee"] },
  { group: "Service role", options: ["Consulting", "Design", "Installation", "Repair & maintenance", "Training", "Technical support"] },
];
export const WORK_MODES = WORK_MODE_GROUPS.flatMap((g) => g.options);
/** BL Step 16 Legal structure: single-select, shown on the profile only (BL 4.16.3). */
export const LEGAL_STRUCTURES = ["Sole owner / freelancer", "Partnership", "Private limited company", "Public limited company", "Government body", "Non-profit / NGO", "Cooperative", "Other"];
/** BL Step 17 options. */
export const SELLS_TO = ["Individual customers", "Businesses", "Government", "Wholesale buyers", "International buyers"];

/** Dialling codes for the Step 7 phone default (BL 4.7.1: country code defaults from Step 4). Mock subset of the country table. */
export const DIAL_CODES: Record<string, { code: string; example: string }> = {
  US: { code: "+1", example: "+1 512 555 0123" },
  CA: { code: "+1", example: "+1 416 555 0123" },
  GB: { code: "+44", example: "+44 20 7946 0123" },
};

export const SERVICE_AREA_KIND_LABEL: Record<ServiceArea["kind"], string> = { CITY: "City", REGIONAL: "Regional", NATIONAL: "National", INTERNATIONAL: "International" };

/** Plain-words summary of the one service area (BL 4.6.3), defaulting to the business's own place. */
export function serviceAreaText(sa: ServiceArea, own: { cityName: string; region?: string; countryName: string }, countryName: (code: string) => string = (c) => c) {
  if (sa.kind === "CITY") return `City · ${sa.cityName ?? own.cityName}`;
  if (sa.kind === "REGIONAL") return `Regional · ${sa.regionName ?? own.region ?? "Own region"}`;
  if (sa.kind === "NATIONAL") return `National · ${sa.countryName ?? own.countryName}`;
  return `International · ${sa.countries === "WORLDWIDE" ? "Worldwide" : sa.countries.map(countryName).join(", ")}`;
}

/** BL 4.5.1 / 4.2.2: the pin is required only for a Physical location (strictest answer wins). */
export const needsPin = (modes: OperatingMode[] = []) => modes.includes("PHYSICAL");
/** BL 4.4.1 table: the show-street toggle exists only for At customer / Mobile unit. */
export const canToggleStreet = (modes: OperatingMode[] = []) =>
  !modes.includes("PHYSICAL") && (modes.includes("AT_CUSTOMER") || modes.includes("MOBILE_UNIT"));

/** Shared item states incl. the "approved but no days" display state (OF/EV/AU/BO). */
export function itemStateBadge(i: Pick<ItemBase, "state" | "daysExhausted">): { label: string; tone: BadgeTone } {
  if (i.daysExhausted && (i.state === "LIVE" || i.state === "SCHEDULED")) return { label: "Approved · not showing — buy days", tone: "warning" };
  const map: Record<ItemState, { label: string; tone: BadgeTone }> = {
    DRAFT: { label: "Draft", tone: "neutral" },
    PENDING: { label: "Waiting for review", tone: "info" },
    SCHEDULED: { label: "Scheduled", tone: "navy" },
    LIVE: { label: "Live", tone: "success" },
    CANCELLED: { label: "Cancelled", tone: "neutral" },
    ENDED: { label: "Ended", tone: "neutral" },
    ARCHIVED: { label: "Past", tone: "neutral" },
    DELETED: { label: "Deleted", tone: "danger" },
    REMOVED: { label: "Removed", tone: "danger" },
  };
  return map[i.state];
}

/** BL 3.8: Live and Scheduled items are never edited — Duplicate instead. */
export const isLocked = (s: ItemState) => s === "LIVE" || s === "SCHEDULED";
