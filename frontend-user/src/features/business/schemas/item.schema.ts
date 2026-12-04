import { PHOTO_UPLOAD_AVAILABLE } from "@/constants/features";
import { z } from "zod";
import { BUSINESS_LIMITS, LIMITS } from "@/constants/limits";
import { browserZone, endOfStartDay, startsAtEndOfDay, utcToZonedInput, zonedToUtc } from "@/features/items/lib/time";
import { BO_MAX_INT, boFieldsOf, isBoInt } from "@/features/items/lib/opportunity-fields";
import type { ItemKind } from "@/types/item";

const I = LIMITS.item;
const B = BUSINESS_LIMITS;
const https = /^https:\/\/\S+\.\S+/;

/** AU 4.1 / AU 6.2 own limits. */
export const AUCTION_LIMITS = { venueName: B.itemDetailText, startingPrice: B.itemDetailText, viewingTimes: B.itemLongText, howToTakePart: B.itemShortText, terms: B.itemShortText } as const;

const venueSchema = z.object({
  name: z.string().max(AUCTION_LIMITS.venueName),
  countryCode: z.string(),
  countryName: z.string(),
  cityId: z.string(),
  cityName: z.string(),
  region: z.string(),
  street: z.string().max(LIMITS.listing.street),
  landmark: z.string().max(LIMITS.listing.landmark),
  area: z.string().max(LIMITS.listing.area),
  /** Rule 4.4.14.5, checked against the VENUE pin (AU 4.1.7); the server re-checks. */
  areaChecked: z.boolean(),
  pin: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  /** True once the pin passed all three Rule 4.7.4 tests for the picked country and city. */
  pinOk: z.boolean(),
});

export const itemSchema = z
  .object({
    kind: z.enum(["OFFER", "EVENT", "AUCTION", "OPPORTUNITY"]),
    title: z.string().max(I.title),
    description: z.string().max(I.description),
    images: z.array(z.string()).max(I.images),
    category: z.string(),
    searchTerms: z.array(z.string()).max(I.searchTerms),
    delivery: z.enum(["", "IN_PERSON", "WE_COME_TO_YOU", "ONLINE", "HYBRID"]),
    venueMode: z.enum(["", "LISTING_ADDRESS", "ELSEWHERE"]),
    venue: venueSchema,
    reachLevel: z.enum(["CITY", "REGIONAL", "NATIONAL", "WORLDWIDE"]),
    reachPlaceId: z.string(),
    reachPlaceName: z.string(),
    /** NATIONAL: the one country. WORLDWIDE: the countries picked (none = anywhere). */
    reachCountries: z.array(z.string()),
    /** CITY with place "OTHER": the city the owner typed. */
    reachCityOther: z.string().max(100),
    /** Set by the reach section when Rule 4.7.1 applies to the chosen city. */
    farRequired: z.boolean(),
    farDeclaration: z.enum(["", "DELIVERY", "ONLINE", "ON_SITE"]),
    /** The item's zone; typed times are wall-clock times in it (Rule 6.7.2). */
    timezone: z.string(),
    visibleFrom: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
    auction: z.object({
      biddingLink: z.string(),
      biddingMethod: z.enum(["", "LIVE", "TIMED", "SEALED"]),
      reserve: z.enum(["", "RESERVE", "NO_RESERVE"]),
      startingPrice: z.string().max(AUCTION_LIMITS.startingPrice),
      viewingTimes: z.string().max(AUCTION_LIMITS.viewingTimes),
      howToTakePart: z.string().max(AUCTION_LIMITS.howToTakePart),
      terms: z.string().max(AUCTION_LIMITS.terms),
    }),
    confirm: z.boolean(),
    /** Editing a Live or Scheduled item: its Visible from has already passed on purpose, so that check is skipped. */
    approved: z.boolean(),
    details: z.record(z.string(), z.union([z.string(), z.array(z.string()), z.boolean()]).optional()),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) => ctx.addIssue({ code: "custom", path: path.split("."), message });
    const noun = { OFFER: "offer", EVENT: "event", AUCTION: "auction", OPPORTUNITY: "opportunity" }[v.kind];
    const isBO = v.kind === "OPPORTUNITY";
    const hasVenue = v.kind === "EVENT" || v.kind === "AUCTION";
    const tz = v.timezone || browserZone();
    const toMs = (s: string) => (s ? zonedToUtc(s, tz).getTime() : NaN);

    if (!v.title.trim()) add("title", isBO ? "Give your opportunity a title." : v.kind === "OFFER" ? "Give your offer a headline." : `Give your ${noun} a title.`);
    if (isBO && !v.description.trim()) add("description", "Describe the opportunity.");
    if (!isBO && PHOTO_UPLOAD_AVAILABLE && v.images.length === 0) add("images", "Add at least one photo.");
    if (!v.category) add("category", isBO ? "Pick what you are offering." : v.kind === "OFFER" ? "Pick the one kind of deal this is." : v.kind === "EVENT" ? "Pick the kind of event." : "Pick what is being auctioned.");
    if (!isBO && !v.delivery) add("delivery", v.kind === "OFFER" ? "Choose how the customer gets this." : v.kind === "EVENT" ? "Choose how people attend." : "Choose how people can take part.");
    // TODO(spec): Rule 4.5.1 says the place is never empty but gives no error text.
    // The scope decides what is required: Local a city (or a typed one), National one country, International anything.
    if (v.reachLevel === "CITY" && v.reachPlaceId === "OTHER") {
      if (!v.reachCityOther.trim()) add("reachCityOther", "Type the name of the city.");
    } else if (v.reachLevel === "NATIONAL") {
      if (v.reachCountries.length !== 1) add("reachPlaceId", "Choose the country this is shown in.");
    } else if (v.reachLevel !== "WORLDWIDE" && !v.reachPlaceId) add("reachPlaceId", "Choose the place this is shown in.");
    // TODO(spec): Rule 4.7.1 requires the declaration but gives no error text.
    if (v.farRequired && !v.farDeclaration) add("farDeclaration", "Say how you serve this city.");

    if (!v.visibleFrom) add("visibleFrom", "This time has already passed.");
    else if (!v.approved && toMs(v.visibleFrom) < Date.now() - 60_000) add("visibleFrom", "This time has already passed.");
    const from = toMs(v.visibleFrom);
    const start = toMs(v.startsAt);
    const end = toMs(v.endsAt);

    if (hasVenue && v.delivery !== "ONLINE") {
      // TODO(spec): AU 4.1 field 7 gives one message (for the pin); name and city have no text of their own.
      if (!v.venueMode) add("venueMode", `Place the pin where the ${noun} happens.`);
      if (v.venueMode === "ELSEWHERE") {
        if (!v.venue.name.trim()) add("venue.name", "Add the venue name.");
        if (!v.venue.countryCode || !v.venue.cityId) add("venue.cityId", "Pick the venue's country and city.");
        if (!v.venue.pin || !v.venue.pinOk) add("venue.pin", `Place the pin where the ${noun} happens.`);
      }
    }

    if (isBO) {
      // BO 4.1 field 7: a date; the post ends 23:59 that day in the business's zone, at most 180 days after Visible from.
      const dayDiff = v.endsAt && v.visibleFrom ? (Date.parse(`${v.endsAt.slice(0, 10)}T00:00:00Z`) - Date.parse(`${v.visibleFrom.slice(0, 10)}T00:00:00Z`)) / 86_400_000 : NaN;
      if (!v.endsAt || end <= from || !(dayDiff <= B.opportunityMaxOpenDays)) add("endsAt", "Choose a date within 180 days of Visible from.");
      if (!v.confirm) add("confirm", "Tick the confirmation to submit.");
      for (const f of boFieldsOf(v.category, v.details)) {
        const val = v.details[f.key];
        const empty = !val || (Array.isArray(val) && val.length === 0);
        if (f.required && empty) add(`details.${f.key}`, `Pick the ${f.label.toLowerCase()}.`);
        // TODO(spec): BO 4.2 gives limits for text and whole-number fields but no error text.
        else if (f.kind === "text" && typeof val === "string" && val.length > (f.max ?? 100)) add(`details.${f.key}`, `Keep this to ${f.max} characters or fewer.`);
        else if ((f.kind === "int" || f.kind === "intUnit") && typeof val === "string" && val.trim() && !isBoInt(val.trim())) add(`details.${f.key}`, `Enter a whole number from 0 to ${BO_MAX_INT.toLocaleString("en-US")}.`);
      }
      return;
    }

    if (!v.startsAt) add("startsAt", v.kind === "EVENT" ? "When does the event start?" : v.kind === "AUCTION" ? "When does the auction start?" : "The deal can't start before people can see it.");
    else if (start < from) add("startsAt", v.kind === "OFFER" ? "The deal can't start before people can see it." : `The ${noun} can't start before people can see it.`);

    if (v.kind === "AUCTION") {
      // AU 4.1 field 18: optional unless the start is 23:59, when no end of day can be computed.
      if (!v.endsAt && v.startsAt && startsAtEndOfDay(v.startsAt)) add("endsAt", "Choose when the auction ends.");
    } else if (!v.endsAt) add("endsAt", v.kind === "OFFER" ? "The deal must end after it starts." : "The event must end after it starts.");
    if (v.endsAt && !Number.isNaN(start) && end <= start) add("endsAt", v.kind === "OFFER" ? "The deal must end after it starts." : `The ${noun} must end after it starts.`);

    const d = v.details;
    const online = v.delivery === "ONLINE";
    const hybrid = v.delivery === "HYBRID";
    if (v.kind === "EVENT") {
      if (!d.entry) add("details.entry", "Is it free or paid to attend?");
      if (d.entry === "Paid" && !String(d.price ?? "").trim()) add("details.price", "Say what it costs.");
      if ((online || hybrid) && !d.joinLink && !d.bookingLink) add("details.joinLink", "Add a join link or a way to book.");
      for (const k of ["joinLink", "bookingLink"]) if (d[k] && !https.test(String(d[k]))) add(`details.${k}`, "This link doesn't work.");
    }
    if (v.kind === "AUCTION") {
      const link = v.auction.biddingLink.trim();
      // The real link check is the Safety Gate's (Rule 3.3.3 step 2); this only catches an obvious non-link.
      if ((online || hybrid) && !link) add("auction.biddingLink", "Add the link where people bid online.");
      else if (link && !https.test(link)) add("auction.biddingLink", "Add the link where people bid online.");
      if (!v.auction.reserve) add("auction.reserve", "Is there a reserve price?");
    }
  });

export type ItemValues = z.infer<typeof itemSchema>;

/** One word, max 30, no spaces (AU 4.1 field 5). Any language is accepted (AU 4.1.5). */
export function validateSearchTerm(t: string, all: string[]) {
  if (/\s/.test(t) || t.length > I.searchTerm) return "Each search word is one word, up to 30 letters.";
  if (all.includes(t)) return "Already added.";
  return null;
}

/** Exception 11 preview: the end the server will store when Auction ends is left empty. */
export function computedAuctionEnd(v: Pick<ItemValues, "startsAt" | "endsAt" | "timezone">): Date | null {
  if (v.endsAt || !v.startsAt || startsAtEndOfDay(v.startsAt)) return null;
  return endOfStartDay(v.startsAt, v.timezone || browserZone());
}

export const emptyVenue = (): ItemValues["venue"] => ({ name: "", countryCode: "", countryName: "", cityId: "", cityName: "", region: "", street: "", landmark: "", area: "", areaChecked: false, pin: null, pinOk: false });

export function itemDefaults(kind: ItemKind, place: { cityId: string; cityName: string; timezone: string }): ItemValues {
  const tz = place.timezone || browserZone();
  // AU 4.1 field 16: Visible from defaults to now.
  const now = utcToZonedInput(new Date(Date.now() + 5 * 60_000), tz);
  // BO 4.1 field 7: default Visible from + 180 days, a date that closes at 23:59.
  const boEnd = `${utcToZonedInput(new Date(Date.now() + 5 * 60_000 + 180 * 86_400_000), tz).slice(0, 10)}T23:59`;
  return {
    kind, title: "", description: "", images: [], category: "", searchTerms: [], delivery: "",
    venueMode: "", venue: emptyVenue(),
    reachLevel: "CITY", reachPlaceId: place.cityId, reachPlaceName: place.cityName, reachCountries: [], reachCityOther: "", farRequired: false, farDeclaration: "",
    timezone: tz, visibleFrom: now,
    // AU 4.1 field 17: Auction starts has no default.
    startsAt: kind === "OFFER" ? now : "", endsAt: kind === "OPPORTUNITY" ? boEnd : "",
    auction: { biddingLink: "", biddingMethod: "", reserve: "", startingPrice: "", viewingTimes: "", howToTakePart: "", terms: "" },
    confirm: false, approved: false, details: {},
  };
}
