import { OTHER } from "@/constants/places";
import type { CategoryRef, DeliveryLabel, OperatingMode, ServiceArea } from "@/types/listing";
import type { OwnerListing } from "@/services/business.service";
import { isOtherCategory } from "@/services/category.service";
import type { AddressValues, BasicsValues, CategoryValues, ContactValues, LinksValues, ProfileValues, ServiceAreaValues } from "../schemas/listing.schema";

type L = Partial<OwnerListing>;

export const toBasics = (l: L): BasicsValues => ({ name: l.name ?? "", tagline: l.tagline ?? "", contactTitle: l.contactPerson?.title ?? "", contactName: l.contactPerson?.name ?? "" });
export const fromBasics = (v: BasicsValues): L => ({
  name: v.name.trim(),
  tagline: v.tagline?.trim() || undefined,
  contactPerson: v.contactName?.trim() ? { title: v.contactTitle || undefined, name: v.contactName.trim() } : undefined,
});

/** BL 4.2.6: one card value, first match wins top to bottom. */
export function deliveryLabelFor(modes: OperatingMode[]): DeliveryLabel {
  if (modes.includes("ONLINE") && modes.length > 1) return "In person and online";
  if (modes.includes("PHYSICAL")) return "In person";
  if (modes.includes("AT_CUSTOMER") || modes.includes("MOBILE_UNIT")) return "We come to you";
  if (modes.includes("ONLINE")) return "Online";
  return "In person";
}

export const toCategory = (l: L): CategoryValues => ({
  primaryId: l.primaryCategory?.id ?? "",
  otherType: l.otherBusinessType ?? "",
  extras: (l.extraCategories ?? []).map((c) => ({ id: c.id, otherType: l.extraOtherTypes?.[c.id] ?? "" })),
});
/** BL 13.114: picking a real category discards the typed name. */
export function fromCategory(v: CategoryValues, all: CategoryRef[]): L {
  const find = (id: string) => all.find((c) => c.id === id);
  const extras = v.extras.filter((e) => e.id);
  const extraOtherTypes: Record<string, string> = {};
  extras.forEach((e) => {
    if (isOtherCategory(e.id) && e.otherType.trim()) extraOtherTypes[e.id] = e.otherType.trim();
  });
  return {
    primaryCategory: find(v.primaryId),
    otherBusinessType: isOtherCategory(v.primaryId) ? v.otherType.trim() || undefined : undefined,
    extraCategories: extras.map((e) => find(e.id)).filter((c): c is CategoryRef => !!c),
    extraOtherTypes,
  };
}

const isCode = (c: string) => /^[A-Z]{2}$/.test(c);

export const toAddress = (l: L): AddressValues => ({
  customCountry: l.address?.countryCode === OTHER ? (l.address.countryName ?? "") : "",
  customCity: l.address?.cityId === OTHER ? (l.address.cityName ?? "") : "",
  countryCode: l.address?.countryCode ?? "",
  cityId: l.address?.cityId ?? "",
  countryName: l.address?.countryName ?? "",
  cityName: l.address?.cityName ?? "",
  area: l.address?.area ?? "",
  street: l.address?.street ?? "",
  landmark: l.address?.landmark ?? "",
  showStreetPublicly: l.address?.showStreetPublicly ?? false,
});
/** BL 4.4.11 tidy (trim, single spaces); BL 13.105: an area belongs to one city, so a city change clears it. */
export function fromAddress(v: AddressValues, prev: L): L {
  const otherCountry = v.countryCode === OTHER;
  const otherCity = otherCountry || v.cityId === OTHER;
  v = {
    ...v,
    cityId: otherCity ? OTHER : v.cityId,
    countryName: otherCountry ? (v.customCountry ?? "").trim() : v.countryName,
    cityName: otherCity ? (v.customCity ?? "").trim() : v.cityName,
  };
  const cityChanged = !!prev.address?.cityId && (prev.address.cityId !== v.cityId || (otherCity && prev.address.cityName !== v.cityName));
  return {
    address: {
      ...prev.address,
      countryCode: v.countryCode,
      countryName: v.countryName || v.countryCode,
      cityId: v.cityId,
      cityName: v.cityName,
      area: cityChanged ? undefined : v.area?.trim().replace(/\s+/g, " ") || undefined,
      street: v.street?.trim() || undefined,
      landmark: v.landmark?.trim() || undefined,
      showStreetPublicly: v.showStreetPublicly,
    },
  };
}

export function toServiceArea(l: L): ServiceAreaValues {
  const sa = l.serviceArea;
  const a = l.address;
  return {
    kind: sa?.kind ?? "",
    cityCountry: a?.countryCode ?? "",
    cityId: sa?.kind === "CITY" ? (sa.cityId ?? a?.cityId ?? "") : (a?.cityId ?? ""),
    cityName: sa?.kind === "CITY" ? (sa.cityName ?? a?.cityName ?? "") : (a?.cityName ?? ""),
    cityCustomCountry: a?.countryCode === OTHER ? (a.countryName ?? "") : "",
    cityCustom: (sa?.kind === "CITY" ? sa.cityId : a?.cityId) === OTHER ? ((sa?.kind === "CITY" ? sa.cityName : a?.cityName) ?? "") : "",
    regionCountry: a?.countryCode ?? "",
    regionId: sa?.kind === "REGIONAL" ? (sa.regionId ?? "") : "",
    regionName: sa?.kind === "REGIONAL" ? (sa.regionName ?? "") : "",
    regionCustomCountry: a?.countryCode === OTHER ? (a.countryName ?? "") : "",
    regionCustom: sa?.kind === "REGIONAL" && sa.regionId === OTHER ? (sa.regionName ?? "") : "",
    nationalCode: sa?.kind === "NATIONAL" ? (sa.countryCode ?? a?.countryCode ?? "") : (a?.countryCode ?? ""),
    nationalCustom: sa?.kind === "NATIONAL" ? (sa.countryCode === OTHER ? (sa.countryName ?? "") : "") : a?.countryCode === OTHER ? (a.countryName ?? "") : "",
    countries: sa?.kind === "INTERNATIONAL" && sa.countries !== "WORLDWIDE" ? sa.countries.filter(isCode) : [],
    customCountries: sa?.kind === "INTERNATIONAL" && sa.countries !== "WORLDWIDE" ? sa.countries.filter((c) => !isCode(c)) : [],
    worldwide: sa?.kind === "INTERNATIONAL" && sa.countries === "WORLDWIDE",
    declaration: l.serviceDeclaration ?? [],
  };
}
export function fromServiceArea(v: ServiceAreaValues, ownCityId: string, countryName: (code: string) => string): L {
  let serviceArea: ServiceArea;
  if (v.kind === "INTERNATIONAL") {
    serviceArea = { kind: "INTERNATIONAL", countries: v.worldwide ? "WORLDWIDE" : [...v.countries, ...(v.customCountries ?? []).map((c) => c.trim())] };
  } else if (v.kind === "REGIONAL") {
    const typed = v.regionCountry === OTHER || v.regionId === OTHER;
    serviceArea = typed ? { kind: "REGIONAL", regionId: OTHER, regionName: (v.regionCustom ?? "").trim() } : { kind: "REGIONAL", regionId: v.regionId, regionName: v.regionName };
  } else if (v.kind === "NATIONAL") {
    serviceArea = v.nationalCode === OTHER ? { kind: "NATIONAL", countryCode: OTHER, countryName: (v.nationalCustom ?? "").trim() } : { kind: "NATIONAL", countryCode: v.nationalCode, countryName: countryName(v.nationalCode) };
  } else {
    const typed = v.cityCountry === OTHER || v.cityId === OTHER;
    serviceArea = typed ? { kind: "CITY", cityId: OTHER, cityName: (v.cityCustom ?? "").trim() } : { kind: "CITY", cityId: v.cityId, cityName: v.cityName };
  }
  const wider = serviceArea.kind !== "CITY" || serviceArea.cityId !== ownCityId || (serviceArea.cityId === OTHER && v.declaration.length > 0);
  return { serviceArea, serviceDeclaration: wider ? v.declaration : [] };
}
/** BL 4.6.9: Online → Online; At the customer / Mobile unit → On-site; Physical and Home-based → nothing. */
export function declarationFromModes(modes: OperatingMode[]): ServiceAreaValues["declaration"] {
  const d: ServiceAreaValues["declaration"] = [];
  if (modes.includes("ONLINE")) d.push("ONLINE");
  if (modes.includes("AT_CUSTOMER") || modes.includes("MOBILE_UNIT")) d.push("ON_SITE");
  return d;
}

const clean = (v: string) => v.replace(/[\s()-]/g, "");

export function toContact(l: L): ContactValues {
  const c = l.contact ?? {};
  const phone = c.primaryPhone?.e164 ?? "";
  const same = !!phone && c.whatsapp === phone;
  return {
    phone,
    phoneVerified: !!c.primaryPhone?.verified,
    email: c.email?.address ?? "",
    emailVerified: !!c.email?.verified,
    whatsappSame: same,
    whatsapp: c.whatsapp && !same ? c.whatsapp : "",
    whatsappVerified: same ? !!c.primaryPhone?.verified : !!c.whatsappVerified,
    extraPhones: (c.extraPhones ?? []).map((p) => ({ label: p.label, e164: p.e164, verified: !!p.verified })),
  };
}
/** BL 4.7.8–4.7.9: a changed number restarts verification; the old one keeps working until the new one is verified (server). */
export function fromContact(v: ContactValues): L {
  const phone = clean(v.phone);
  const whatsapp = v.whatsappSame ? phone : clean(v.whatsapp);
  return {
    contact: {
      primaryPhone: phone ? { e164: phone, verified: v.phoneVerified } : undefined,
      email: v.email ? { address: v.email.trim(), verified: v.emailVerified } : undefined,
      whatsapp: whatsapp || undefined,
      whatsappVerified: v.whatsappSame ? v.phoneVerified : v.whatsappVerified,
      extraPhones: v.extraPhones.filter((p) => p.e164).map((p) => ({ label: p.label.trim(), e164: clean(p.e164), verified: p.verified })),
    },
  };
}

export const toProfile = (l: L): ProfileValues => ({
  priceRange: l.priceRange ?? "",
  amenities: l.amenities ?? [],
  offeringTypes: l.offeringTypes ?? [],
  workModes: l.workModes ?? [],
  legalStructure: l.legalStructure ?? "",
  sellsTo: l.sellsTo ?? [],
  yearEstablished: l.yearEstablished ? String(l.yearEstablished) : "",
  employees: l.employees ?? "",
});
export const fromProfile = (v: ProfileValues): L => ({
  priceRange: v.priceRange || undefined,
  amenities: v.amenities,
  offeringTypes: v.offeringTypes,
  workModes: v.workModes,
  legalStructure: v.legalStructure || undefined,
  sellsTo: v.sellsTo,
  yearEstablished: v.yearEstablished ? Number(v.yearEstablished) : undefined,
  employees: v.employees || undefined,
});

export const toLinks = (l: L): LinksValues => ({ links: (l.links ?? []).map((x) => ({ url: x.url, label: x.label ?? "" })), faqs: l.faqs ?? [] });
/** Empty rows are dropped on save. */
export const fromLinks = (v: LinksValues): L => ({
  links: v.links.filter((x) => x.url).map((x) => ({ url: x.url, label: x.label.trim() || undefined })),
  faqs: v.faqs.filter((f) => f.question && f.answer),
});
