import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { env } from "@/config/env";
import type { ApiBusiness, ApiBusinessStatus, ApiCategoryNode, ApiCity, ApiCountry, ApiHoursRow, ApiListing, ApiReview, ApiSearchItem } from "./api-types";
import type { City, Country } from "@/types/geo";
import type { Review } from "@/types/engagement";
import type { CategoryRef, Listing, ListingOwnerFields, ListingPhoto, ListingState, ListingSummary, OpeningHours, OperatingMode, PriceRange, PublicListing, ReachBadge, ServiceArea } from "@/types/listing";
import type { ItemBase, ItemDetails, ItemKind, ItemState, ReachLevel } from "@/types/item";

/* ------------------------------------------------------------------------------------------------
 * Backend -> frontend mappers. Components keep receiving the types they already use; every difference
 * between the two models is handled here and nowhere else.
 * ---------------------------------------------------------------------------------------------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string | undefined | null): boolean => !!v && UUID.test(v);

/** Same rules as the API's slug helper, so a city name maps to the same URL segment on both sides. */
export function slugify(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 80) || "item"
  );
}

/* ---- categories ---- */

/** Flattens the API's tree into the flat list the screens use. `path` holds names from the root down. */
export function flattenCategories(nodes: ApiCategoryNode[], parents: string[] = []): CategoryRef[] {
  return nodes.flatMap((n) => {
    const path = [...parents, n.name];
    return [{ id: n.id, name: n.name, path, slug: n.slug }, ...flattenCategories(n.children, path)];
  });
}

/* ---- places ---- */

export const toCountry = (c: ApiCountry): Country => ({ code: c.code, name: c.name, slug: c.code.toLowerCase() });

export const toCity = (c: ApiCity): City => ({ id: c.id, name: c.name, slug: c.slug, region: c.region?.name ?? "", regionId: c.region?.id, countryCode: c.countryCode });

/* ---- hours ---- */

/**
 * A listing with no saved zone stays "" (unknown): hours.ts then reads it in the viewer's own zone and shows no note (BL 4.9.9).
 * Never fill it from Intl here: this mapper also runs on the server, where the zone is UTC and would differ from a Karachi visitor.
 */

export function toOpeningHours(rows: ApiHoursRow[]): OpeningHours | undefined {
  if (!rows.length) return undefined;
  const days = new Map<number, OpeningHours["days"][number]>();
  for (const r of rows) {
    const d = days.get(r.dayOfWeek) ?? { day: r.dayOfWeek, ranges: [] };
    if (r.open24h) d.open24h = true;
    else if (r.closed) d.closed = true;
    else if (r.opensAt && r.closesAt) d.ranges.push({ open: r.opensAt, close: r.closesAt });
    days.set(r.dayOfWeek, d);
  }
  return { timezone: rows.find((r) => r.timeZone)?.timeZone ?? "", days: [...days.values()].sort((a, b) => a.day - b.day) };
}

export interface HoursRowInput {
  dayOfWeek: number;
  open24h?: boolean;
  closed?: boolean;
  opensAt?: string;
  closesAt?: string;
  timeZone: string;
}

export function fromOpeningHours(h: OpeningHours): HoursRowInput[] {
  return h.days.flatMap((d): HoursRowInput[] => {
    if (d.open24h) return [{ dayOfWeek: d.day, open24h: true, timeZone: h.timezone }];
    if (d.closed || d.ranges.length === 0) return [{ dayOfWeek: d.day, closed: true, timeZone: h.timezone }];
    return d.ranges.map((r): HoursRowInput => ({ dayOfWeek: d.day, opensAt: r.open, closesAt: r.close, timeZone: h.timezone }));
  });
}

/* ---- business -> Listing ---- */

/**
 * NO BACKEND YET: dedicated columns for these profile answers. They are kept inside `serviceArea`, which the API
 * declares as extensible JSON, under `extras`, so they survive a reload without a schema change.
 */
export interface ProfileExtras {
  extraCategories?: CategoryRef[];
  extraOtherTypes?: Record<string, string>;
  otherBusinessType?: string;
  contactPerson?: ListingOwnerFields["contactPerson"];
  serviceDeclaration?: ListingOwnerFields["serviceDeclaration"];
  offeringTypes?: string[];
  workModes?: string[];
  sellsTo?: string[];
  legalStructure?: string;
  albums?: string[];
  amenities?: string[];
  links?: Listing["links"];
  faqs?: Listing["faqs"];
  employees?: string;
  extraPhones?: { label: string; e164: string }[];
}

export const EXTRA_KEYS: (keyof ProfileExtras)[] = [
  "extraCategories", "extraOtherTypes", "otherBusinessType", "contactPerson", "serviceDeclaration", "offeringTypes", "workModes",
  "sellsTo", "legalStructure", "albums", "amenities", "links", "faqs", "employees", "extraPhones",
];

const AREA_KINDS = ["CITY", "REGIONAL", "NATIONAL", "INTERNATIONAL"];

/** Splits the stored JSON back into the service area the UI edits and the extras. */
export function unpackServiceArea(raw: Record<string, unknown> | null | undefined): { serviceArea: ServiceArea; extras: ProfileExtras } {
  const { extras, ...rest } = (raw ?? {}) as Record<string, unknown> & { extras?: ProfileExtras };
  const serviceArea = (typeof rest.kind === "string" && AREA_KINDS.includes(rest.kind) ? rest : { kind: "CITY" }) as unknown as ServiceArea;
  return { serviceArea, extras: extras ?? {} };
}

export const packServiceArea = (serviceArea: ServiceArea, extras: ProfileExtras): Record<string, unknown> => ({ ...serviceArea, extras });

export const reachFor = (kind: ServiceArea["kind"]): ReachBadge => (kind === "CITY" ? "Local" : kind === "REGIONAL" ? "Regional" : kind === "NATIONAL" ? "National" : "International");

function deliveryLabelFor(modes: OperatingMode[]): Listing["deliveryLabel"] {
  if (modes.includes("ONLINE") && modes.length > 1) return "In person and online";
  if (modes.includes("PHYSICAL")) return "In person";
  if (modes.includes("AT_CUSTOMER") || modes.includes("MOBILE_UNIT")) return "We come to you";
  if (modes.includes("ONLINE")) return "Online";
  return "In person";
}

const MODES: OperatingMode[] = ["PHYSICAL", "HOME_BASED", "ONLINE", "AT_CUSTOMER", "MOBILE_UNIT"];

const STATE: Record<ApiBusinessStatus, ListingState> = {
  DRAFT: "DRAFT", PENDING: "LIVE", LIVE: "LIVE", DEACTIVATED: "DEACTIVATED", SUSPENDED: "SUSPENDED", DORMANT: "DORMANT",
  // The UI has no Rejected state: the owner sees it as "waiting", with the reviewer's reason (pendingReason below).
  REJECTED: "PENDING", DELETED: "DELETED",
};

const PRICE: PriceRange[] = ["BUDGET", "MID_RANGE", "PREMIUM", "LUXURY"];

export interface MapContext {
  categories: CategoryRef[];
  countries: Country[];
}

const emptyRating = (average: number, count: number): Listing["rating"] => ({ average, count, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });

/** One API business -> the (owner-visible) Listing the screens use. A public view simply lacks the owner fields. */
export function toOwnerListing(b: ApiBusiness, ctx: MapContext): Listing & ListingOwnerFields {
  const { serviceArea, extras } = unpackServiceArea(b.serviceArea);
  const operatingModes = b.operatingModes.filter((m): m is OperatingMode => (MODES as string[]).includes(m));
  const loc = b.location;
  const cat = b.category ? (ctx.categories.find((c) => c.id === b.category!.id) ?? { id: b.category.id, name: b.category.name, path: [b.category.name], slug: b.category.slug }) : undefined;
  const logo = b.media.find((m) => m.kind === "LOGO");
  const cover = b.media.find((m) => m.kind === "COVER");
  const photos: ListingPhoto[] = b.media.filter((m) => m.kind === "GALLERY").map((m) => ({ id: m.id, url: m.url, alt: m.alt ?? "" }));
  const state = STATE[b.status ?? "LIVE"];
  const code = b.code ?? b.slug.split("-").pop() ?? "";
  const phone = b.contactPhone ?? undefined;
  return {
    id: b.id,
    code,
    slug: b.slug.endsWith(`-${code}`) ? b.slug.slice(0, -(code.length + 1)) : b.slug,
    name: b.name,
    tagline: b.tagline ?? undefined,
    state,
    plan: b.plan,
    operatingModes,
    deliveryLabel: deliveryLabelFor(operatingModes),
    reach: reachFor(serviceArea.kind),
    primaryCategory: cat ?? { id: "", name: "Uncategorised", path: ["Uncategorised"], slug: "uncategorised" },
    extraCategories: extras.extraCategories ?? [],
    address: {
      countryCode: loc?.countryCode ?? "",
      countryName: ctx.countries.find((c) => c.code === loc?.countryCode)?.name ?? loc?.countryCode ?? "",
      cityId: loc?.cityId ?? "",
      cityName: loc?.cityName ?? "",
      area: loc?.area ?? undefined,
      street: loc?.street ?? undefined,
      landmark: loc?.landmark ?? undefined,
      showStreetPublicly: loc?.showStreetPublicly,
      plusCode: loc?.plusCode ?? undefined,
      pin: loc?.latitude != null && loc.longitude != null ? { lat: loc.latitude, lng: loc.longitude } : undefined,
    },
    serviceArea,
    contact: {
      primaryPhone: phone ? { e164: phone } : undefined,
      email: b.contactEmail ? { address: b.contactEmail } : undefined,
      whatsapp: b.whatsapp ?? undefined,
      extraPhones: (extras.extraPhones ?? []).map((p) => ({ ...p })),
    },
    description: b.description ?? undefined,
    products: b.products,
    languages: b.languages,
    hours: toOpeningHours(b.hours),
    priceRange: PRICE.includes(b.priceRange as PriceRange) ? (b.priceRange as PriceRange) : undefined,
    amenities: extras.amenities ?? [],
    links: extras.links ?? (b.website ? [{ url: b.website }] : []),
    faqs: extras.faqs ?? [],
    yearEstablished: b.yearEstablished ?? undefined,
    employees: extras.employees,
    logoUrl: logo?.url,
    coverUrl: cover?.url,
    photos,
    urlPath: b.publicPath,
    areaChecked: undefined,
    rating: emptyRating(b.ratingAverage, b.ratingCount),
    // NO BACKEND YET: contact/save/share/follower counters.
    counts: { contacts: 0, saves: 0, shares: 0, followers: 0 },
    fastResponse: b.fastResponse ?? false,
    profileStrength: 0,
    createdAt: b.createdAt ?? b.publishedAt ?? new Date(0).toISOString(),
    updatedAt: b.updatedAt ?? b.publishedAt ?? new Date(0).toISOString(),
    offeringTypes: extras.offeringTypes,
    workModes: extras.workModes,
    sellsTo: extras.sellsTo,
    legalStructure: extras.legalStructure,
    albums: extras.albums,
    serviceDeclaration: extras.serviceDeclaration,
    otherBusinessType: extras.otherBusinessType,
    extraOtherTypes: extras.extraOtherTypes,
    contactPerson: extras.contactPerson,
    myRole: b.myRole === "OWNER" || b.myRole === "MANAGER" || b.myRole === "STAFF" ? b.myRole : undefined,
    pendingReason: b.status === "REJECTED" ? { field: "Whole listing", message: b.rejectedReason ?? "The review team sent this back. Fix it and send it again." } : undefined,
    suspension: b.status === "SUSPENDED" ? { reason: b.suspendedReason ?? "This listing was suspended.", appealed: false } : undefined,
  };
}

/** The public page data: the same mapping, but only what a stranger may see. */
export function toPublicBusiness(b: ApiBusiness, ctx: MapContext): PublicListing {
  const l = toOwnerListing(b, ctx);
  const { contactPerson: _c, myRole: _r, pendingReason: _p, suspension: _s, heldChanges: _h, areaQuestion: _a, switchCards: _w, droppedToFree: _d, notices: _n, ...rest } = l;
  return { ...rest, profileStrength: 0 };
}

/** One phone number as E.164 (`+923001234567`) for tel:, sms: and wa.me links; null when it cannot be read as a number. */
export function toE164(raw: string | null | undefined, countryCode?: string): string | null {
  if (!raw) return null;
  const text = raw.trim();
  const parsed = parsePhoneNumberFromString(text.startsWith("00") ? `+${text.slice(2)}` : text, (countryCode?.toUpperCase() || undefined) as CountryCode | undefined);
  return parsed?.isPossible() ? parsed.number : null;
}

/** Search result -> the card type. Only what the search index holds is filled in. */
export function toSummary(i: ApiSearchItem, ctx: MapContext): ListingSummary {
  const code = i.slug?.split("-").pop() ?? "";
  // By id when the API sends it (names can repeat across parents); by name only for engines that do not.
  const cat = (i.categoryId ? ctx.categories.find((c) => c.id === i.categoryId) : undefined) ?? ctx.categories.find((c) => c.name === i.categoryName);
  const countryCode = i.countryCode ?? "";
  return {
    id: i.id,
    code,
    slug: i.slug && code ? i.slug.slice(0, -(code.length + 1)) : (i.slug ?? ""),
    name: i.name,
    tagline: i.tagline ?? undefined,
    reach: "Local",
    primaryCategory: cat ?? { id: "", name: i.categoryName ?? "", path: i.categoryName ? [i.categoryName] : [], slug: i.categoryName ? slugify(i.categoryName) : "" },
    address: {
      countryCode,
      countryName: ctx.countries.find((c) => c.code === countryCode)?.name ?? countryCode,
      cityId: "",
      cityName: i.cityName ?? "",
      area: i.area ?? undefined,
    },
    deliveryLabel: "In person",
    rating: emptyRating(i.ratingAverage, i.ratingCount),
    counts: { contacts: 0, saves: 0, shares: 0, followers: 0 },
    fastResponse: i.fastResponse ?? false,
    logoUrl: i.thumbnailUrl ?? undefined,
    contact: searchContact(i.contact, countryCode),
    hours: undefined,
    description: undefined,
    serviceArea: { kind: "CITY" },
    operatingModes: [],
    areaChecked: undefined,
    urlPath: i.publicPath ?? undefined,
    distanceKm: i.group === "NEARBY" && i.distanceKm != null ? Math.round(i.distanceKm * 10) / 10 : undefined,
  };
}

/** Only the buttons a listing really has: a missing or unreadable value gives no button. */
function searchContact(c: ApiSearchItem["contact"], countryCode: string): ListingSummary["contact"] {
  if (!c) return {};
  const phone = toE164(c.phone, countryCode);
  const wa = toE164(c.whatsapp, countryCode);
  const email = c.email?.trim();
  return { primaryPhone: phone ? { e164: phone } : undefined, whatsapp: wa ?? undefined, email: email ? { address: email } : undefined };
}

/* ---- backend Listing (post) -> ItemBase ---- */

type StoredDetails = {
  category?: string;
  delivery?: ItemBase["delivery"];
  venue?: ItemBase["venue"];
  farCityDeclaration?: ItemBase["farCityDeclaration"];
  timezone?: string;
  auction?: ItemBase["auction"];
  reachPlaceId?: string | null;
  endsComputed?: boolean;
  values?: ItemDetails;
  type?: string;
};

export const storedDetails = (l: Pick<ApiListing, "details">): StoredDetails => (l.details ?? {}) as StoredDetails;

/**
 * An upload path such as /uploads/x.jpg is made absolute against the API origin so it loads from any page. A stored
 * absolute URL that points at an /uploads/ file on some other origin (a localhost address saved while the API's
 * PUBLIC_API_URL was unset, or an old host) is moved onto the current API origin, so a wrong stored origin never breaks the photo.
 */
export function absoluteMediaUrl(url: string): string {
  if (!url || url.startsWith("data:") || url.startsWith("blob:")) return url;
  const apiOrigin = (() => { try { return env.apiUrl ? new URL(env.apiUrl).origin : ""; } catch { return ""; } })();
  if (url.startsWith("/")) return apiOrigin ? `${apiOrigin}${url}` : url;
  try {
    const u = new URL(url);
    const m = u.pathname.match(/\/uploads\/[^/]+$/);
    if (apiOrigin && m && u.origin !== apiOrigin) return `${apiOrigin}${m[0]}`;
  } catch { /* not a URL: leave it for the browser */ }
  return url;
}

export function toItem(l: ApiListing): ItemBase & { details?: ItemDetails } {
  const d = storedDetails(l);
  const daysLeft = Math.max(0, l.daysBought - l.daysUsed);
  const level = (["CITY", "REGIONAL", "NATIONAL", "WORLDWIDE"] as ReachLevel[]).includes(l.reachLevel as ReachLevel) ? (l.reachLevel as ReachLevel) : "CITY";
  return {
    id: l.id,
    kind: l.kind as ItemKind,
    listingId: l.businessId,
    listingName: l.business.name,
    title: l.title,
    description: l.description,
    images: l.media.map((m) => absoluteMediaUrl(m.url)),
    category: d.category ?? d.type,
    searchTerms: l.searchTerms,
    state: l.status as ItemState,
    daysExhausted: daysLeft === 0,
    daysLeft,
    daysBought: l.daysBought,
    daysUsed: l.daysUsed,
    reach: { level, placeId: d.reachPlaceId ?? null, place: l.reachCityOther?.trim() || l.reachPlace || "", countries: l.reachCountries ?? [], cityOther: l.reachCityOther ?? undefined },
    delivery: d.delivery,
    venue: d.venue,
    farCityDeclaration: d.farCityDeclaration,
    timezone: d.timezone,
    visibleFrom: l.visibleFrom ?? l.createdAt,
    visibleUntil: l.visibleUntil ?? undefined,
    startsAt: l.startsAt ?? undefined,
    endsAt: l.endsAt ?? undefined,
    endsComputed: d.endsComputed,
    auction: d.auction,
    removal: l.removedReason && l.status !== "DRAFT" ? { reason: l.removedReason } : undefined,
    checkFailure: l.removedReason && l.status === "DRAFT" ? { reason: l.removedReason } : undefined,
    submittedAt: l.status === "DRAFT" ? undefined : l.updatedAt,
    updatedAt: l.updatedAt,
    createdAt: l.createdAt,
    details: d.values,
  };
}

/* ---- reviews ---- */

export function toReview(r: ApiReview, viewerId?: string | null): Review {
  return {
    id: r.id,
    authorName: r.author.displayName ?? "Anonymous",
    stars: Math.min(5, Math.max(1, r.rating)) as Review["stars"],
    text: r.body ?? undefined,
    photos: r.photos.map((p) => p.url),
    helpfulCount: r.helpfulCount,
    markedHelpful: r.markedHelpful,
    state: r.status,
    reply: r.reply ? { businessName: r.business?.name ?? "", text: r.reply.body, at: r.reply.createdAt, edited: r.reply.updatedAt !== r.reply.createdAt ? true : undefined } : undefined,
    mine: viewerId ? r.authorId === viewerId : undefined,
    createdAt: r.createdAt,
    editableUntil: new Date(new Date(r.createdAt).getTime() + 24 * 3_600_000).toISOString(),
    edited: r.editedAt ? true : undefined,
    authorId: r.authorId,
  };
}

/* ---- reports ---- */

export type ApiReportReason = "FAKE_OR_MISLEADING" | "SPAM" | "SCAM" | "INAPPROPRIATE" | "COPYRIGHT" | "BANNED_OR_REGULATED" | "DEAD_OR_UNSAFE_LINK" | "OTHER";

/** The report forms offer plain-language reasons; the API takes a fixed list. The original wording is also sent as the note. */
export function toReportReason(text: string): ApiReportReason {
  const t = text.toLowerCase();
  if (t.includes("copyright") || t.includes("stolen")) return "COPYRIGHT";
  if (t.includes("scam")) return "SCAM";
  if (t.includes("spam")) return "SPAM";
  if (t.includes("inappropriate") || t.includes("offensive")) return "INAPPROPRIATE";
  if (t.includes("banned") || t.includes("regulated") || t.includes("illegal")) return "BANNED_OR_REGULATED";
  if (t.includes("link")) return "DEAD_OR_UNSAFE_LINK";
  if (t.includes("fake") || t.includes("not a real") || t.includes("pretending") || t.includes("does not exist") || t.includes("false") || t.includes("not about")) return "FAKE_OR_MISLEADING";
  return "OTHER";
}
