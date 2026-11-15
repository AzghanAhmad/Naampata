import { z } from "zod";
import { LIMITS, BUSINESS_LIMITS } from "@/constants/limits";
import { CUSTOM_PLACE_MAX, OTHER } from "@/constants/places";

const L = LIMITS.listing;
export const E164 = /^\+[1-9]\d{6,14}$/;
/** BL 4.3.13 / 4.13.1: letters, numbers, spaces, and only & - / ' */
export const typeChars = /^[\p{L}\p{N} &\-/']+$/u;
/** BL 4.4.11: one area only — these separators are refused. */
export const AREA_SEPARATORS = /[,;/|&+\n\r]/;

/** Every Step 1–20 message below is quoted from BL Step tables or BL 4.21.3; none is invented (BL 4.21.1). */
export const basicsSchema = z.object({
  name: z.string().trim().min(1, "Please enter your business name.").max(L.name),
  tagline: z.string().max(L.tagline).optional(),
  contactTitle: z.enum(["", "Mr", "Ms", "Dr", "Other"]),
  contactName: z.string().max(L.contactPerson).optional(),
});
export type BasicsValues = z.infer<typeof basicsSchema>;

export const operateSchema = z.object({
  operatingModes: z.array(z.enum(["PHYSICAL", "HOME_BASED", "ONLINE", "AT_CUSTOMER", "MOBILE_UNIT"])).min(1, "Please choose at least one way your business operates."),
});
export type OperateValues = z.infer<typeof operateSchema>;

const otherTypeField = z
  .string()
  .trim()
  .max(L.otherCategory.max)
  .refine((v) => v === "" || v.length >= L.otherCategory.min, "Please type at least 3 characters, or leave this empty.")
  .refine((v) => v === "" || typeChars.test(v), "Please use only letters, numbers, spaces and & - / '.");

export const categorySchema = z
  .object({
    primaryId: z.string().min(1, "Please choose a category so customers can find you."),
    otherType: otherTypeField,
    extras: z.array(z.object({ id: z.string(), otherType: otherTypeField })).max(L.extraCategories),
  })
  .superRefine((v, ctx) => {
    const seen = new Set<string>([v.primaryId]);
    v.extras.forEach((e, i) => {
      if (!e.id) return;
      if (seen.has(e.id)) ctx.addIssue({ code: "custom", message: "You've already chosen this category.", path: ["extras", i, "id"] });
      seen.add(e.id);
    });
  });
export type CategoryValues = z.infer<typeof categorySchema>;

const typedPlace = z.string().max(CUSTOM_PLACE_MAX).optional();

export const addressSchema = z.object({
  countryCode: z.string().min(1, "Please choose your country."),
  cityId: z.string(),
  countryName: z.string(),
  cityName: z.string(),
  /** Typed when the person picks "Other" at the end of the country or city list. */
  customCountry: typedPlace,
  customCity: typedPlace,
  area: z
    .string()
    .max(L.area)
    .refine((v) => !AREA_SEPARATORS.test(v), "Please enter one area only.")
    .optional(),
  street: z.string().max(L.street).optional(),
  landmark: z.string().max(L.landmark).optional(),
  showStreetPublicly: z.boolean(),
}).superRefine((v, ctx) => {
  const add = (path: string, message: string) => ctx.addIssue({ code: "custom", message, path: [path] });
  if (v.countryCode === OTHER && !v.customCountry?.trim()) add("customCountry", "Please type your country.");
  if (v.countryCode !== OTHER && !v.cityId) add("cityId", "Please choose your city from the list.");
  if ((v.countryCode === OTHER || v.cityId === OTHER) && !v.customCity?.trim()) add("customCity", "Please type your city.");
});
export type AddressValues = z.infer<typeof addressSchema>;

/**
 * BL 4.6.3 / 4.6.9 / 4.21.3 Step 6. `ownCityId` decides when the declaration is required:
 * any Regional, National or International area, or a City other than the business's own.
 */
export function serviceAreaIsWider(
  v: { kind: string; cityId: string; cityCountry: string; cityCustom?: string },
  ownCityId: string,
  ownCityCustom: string,
) {
  if (v.kind !== "CITY") return true;
  if (v.cityCountry === OTHER || v.cityId === OTHER) {
    return ownCityId !== OTHER || (v.cityCustom ?? "").trim().toLowerCase() !== ownCityCustom.trim().toLowerCase();
  }
  return !!v.cityId && v.cityId !== ownCityId;
}

export function makeServiceAreaSchema(ownCityId: string, ownCityCustom = "") {
  return z
    .object({
      kind: z.enum(["", "CITY", "REGIONAL", "NATIONAL", "INTERNATIONAL"]),
      cityCountry: z.string(),
      cityId: z.string(),
      cityName: z.string(),
      regionCountry: z.string(),
      regionId: z.string(),
      regionName: z.string(),
      nationalCode: z.string(),
      /** Typed names for "Other" choices. */
      cityCustomCountry: typedPlace,
      cityCustom: typedPlace,
      regionCustomCountry: typedPlace,
      regionCustom: typedPlace,
      nationalCustom: typedPlace,
      customCountries: z.array(z.string().max(CUSTOM_PLACE_MAX)).optional(),
      countries: z.array(z.string()),
      worldwide: z.boolean(),
      declaration: z.array(z.enum(["DELIVERY", "ONLINE", "ON_SITE"])),
    })
    .superRefine((v, ctx) => {
      const add = (path: string, message: string) => ctx.addIssue({ code: "custom", message, path: [path] });
      if (!v.kind) return add("kind", "Please choose where you serve customers.");
      if (v.kind === "CITY") {
        if (v.cityCountry === OTHER && !v.cityCustomCountry?.trim()) add("cityCustomCountry", "Please type the country.");
        if (v.cityCountry !== OTHER && !v.cityId) add("cityId", "Please choose the city you serve.");
        if ((v.cityCountry === OTHER || v.cityId === OTHER) && !v.cityCustom?.trim()) add("cityCustom", "Please type the city.");
      }
      if (v.kind === "REGIONAL") {
        if (v.regionCountry === OTHER && !v.regionCustomCountry?.trim()) add("regionCustomCountry", "Please type the country.");
        if (v.regionCountry !== OTHER && !v.regionId) add("regionId", "Please choose the region you serve.");
        if ((v.regionCountry === OTHER || v.regionId === OTHER) && !v.regionCustom?.trim()) add("regionCustom", "Please type the region.");
      }
      if (v.kind === "NATIONAL") {
        if (!v.nationalCode) add("nationalCode", "Please choose the country you serve.");
        else if (v.nationalCode === OTHER && !v.nationalCustom?.trim()) add("nationalCustom", "Please type the country.");
      }
      if (v.kind === "INTERNATIONAL" && !v.worldwide) {
        const total = v.countries.length + (v.customCountries?.length ?? 0);
        if (total === 0) add("countries", "Please choose at least one country, or Worldwide.");
        else if (total === 1) add("countries", "One country is National. Pick another country to use International.");
      }
      const wider = serviceAreaIsWider(v, ownCityId, ownCityCustom);
      if (wider && v.declaration.length === 0) add("declaration", "Please tell us how you serve these places.");
    });
}
export type ServiceAreaValues = z.infer<ReturnType<typeof makeServiceAreaSchema>>;

const NEITHER = "Please add a phone number or an email so customers can reach you.";

/**
 * BL 4.7.1 / 4.7.2 / 4.21.3 Step 7. When `requireVerified` (publishing), a phone or email only counts once
 * it is verified, because an unverified value is stored but never shown (BL 4.7.8–4.7.9).
 */
export function makeContactSchema(requireVerified: boolean) {
  return z
    .object({
      phone: z.string().trim().refine((v) => v === "" || E164.test(v.replace(/[\s()-]/g, "")), "That phone number doesn't look right. Please check it."),
      phoneVerified: z.boolean(),
      email: z.string().trim().max(LIMITS.email).refine((v) => v === "" || z.email().safeParse(v).success, "That email address doesn't look right. Please check it."),
      emailVerified: z.boolean(),
      whatsappSame: z.boolean(),
      whatsapp: z.string().trim().refine((v) => v === "" || E164.test(v.replace(/[\s()-]/g, "")), "That WhatsApp number doesn't look right. Please check it."),
      whatsappVerified: z.boolean(),
      extraPhones: z
        .array(
          z
            .object({ label: z.string().max(L.phoneLabel), e164: z.string(), verified: z.boolean() })
            .refine((p) => !(p.e164 && !p.label.trim()), { message: "Please give this number a short label, like Sales or Support.", path: ["label"] })
            .refine((p) => !(p.label.trim() && !p.e164), { message: "Please enter the phone number for this label.", path: ["e164"] })
            .refine((p) => !p.e164 || E164.test(p.e164.replace(/[\s()-]/g, "")), { message: "That phone number doesn't look right. Please check it.", path: ["e164"] }),
        )
        .max(L.extraPhones),
    })
    .refine((v) => (requireVerified ? (v.phone !== "" && v.phoneVerified) || (v.email !== "" && v.emailVerified) : v.phone !== "" || v.email !== ""), { message: NEITHER, path: ["phone"] });
}
export type ContactValues = z.infer<ReturnType<typeof makeContactSchema>>;

export const aboutSchema = z.object({
  description: z.string().max(L.description.max).refine((v) => v.trim() === "" || v.trim().length >= L.description.min, "Please write at least 20 characters, or leave this empty."),
  languages: z.array(z.string().max(L.language)),
});
export type AboutValues = z.infer<typeof aboutSchema>;

const thisYear = new Date().getFullYear();
export const profileSchema = z.object({
  priceRange: z.enum(["", "BUDGET", "MID_RANGE", "PREMIUM", "LUXURY"]),
  amenities: z.array(z.string()),
  offeringTypes: z.array(z.string()),
  workModes: z.array(z.string()),
  legalStructure: z.string(),
  sellsTo: z.array(z.string()),
  yearEstablished: z.string().refine((v) => v === "" || (Number(v) >= BUSINESS_LIMITS.yearEstablishedMin && Number(v) <= thisYear), "Please choose a year in the past."),
  employees: z.string(),
});
export type ProfileValues = z.infer<typeof profileSchema>;

const linkRow = z
  .object({ url: z.string().trim(), label: z.string().max(L.linkLabel) })
  .superRefine((v, ctx) => {
    if (!v.url) {
      if (v.label.trim()) ctx.addIssue({ code: "custom", message: "Please enter the link for this label.", path: ["url"] });
      return;
    }
    if (!v.url.startsWith("https://")) return void ctx.addIssue({ code: "custom", message: "The link must start with https://.", path: ["url"] });
    let ok = false;
    try {
      const u = new URL(v.url);
      ok = u.hostname.includes(".") && !/\s/.test(v.url);
    } catch {
      ok = false;
    }
    if (!ok) ctx.addIssue({ code: "custom", message: "That link doesn't look right. Please check it.", path: ["url"] });
  });

const faqRow = z
  .object({ question: z.string().trim().max(BUSINESS_LIMITS.faqQuestion), answer: z.string().trim().max(BUSINESS_LIMITS.faqAnswer) })
  .superRefine((v, ctx) => {
    if (v.question && !v.answer) ctx.addIssue({ code: "custom", message: "Please write the answer to this question.", path: ["answer"] });
    if (!v.question && v.answer) ctx.addIssue({ code: "custom", message: "Please write the question.", path: ["question"] });
  });

export const linksSchema = z.object({
  links: z.array(linkRow).max(L.links.PAID, "A listing holds up to 10 links."),
  faqs: z.array(faqRow).max(L.faqs),
});
export type LinksValues = z.infer<typeof linksSchema>;

/** BL 13.88: duplicate matching ignores upper case, spaces and punctuation. */
export const productKey = (p: string) => p.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** BL 4.21.3 Step 9 client-side checks; the "not a product" list runs on the server (BL 4.13.11). */
export function productLimitError(tag: string, all: string[], isPaid: boolean): string | null {
  if (all.some((p) => productKey(p) === productKey(tag))) return "You've already added this product.";
  if (!isPaid && all.length >= L.products.FREE) return "The Free plan holds 5 products. Upgrade to add more.";
  if (isPaid && all.length >= L.products.PAID) return "A listing holds up to 25 products.";
  return null;
}

export const legalSchema = z.object({
  terms: z.literal(true, { message: "Please accept the terms to publish your listing." }),
  privacy: z.literal(true, { message: "Please accept the terms to publish your listing." }),
  moderation: z.literal(true, { message: "Please accept the terms to publish your listing." }),
});
export type LegalValues = z.infer<typeof legalSchema>;

/** BL 4.21.3 Step 12 album messages. */
export function albumNameError(name: string, existing: string[]): string | null {
  const n = name.trim();
  if (!n) return "Please give the album a name.";
  if (n.length < BUSINESS_LIMITS.albumName.min) return "Album names need at least 3 characters.";
  if (n.length > BUSINESS_LIMITS.albumName.max) return "Album names are up to 40 characters.";
  if (existing.some((a) => a.toLowerCase() === n.toLowerCase())) return "You already have an album with this name.";
  return null;
}
