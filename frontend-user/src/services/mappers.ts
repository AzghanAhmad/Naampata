import { LIMITS } from "@/constants/limits";
import type { Listing, ListingOwnerFields, ListingSummary, PublicListing } from "@/types/listing";

export function toSummary(l: Listing): ListingSummary {
  return {
    id: l.id,
    code: l.code,
    slug: l.slug,
    name: l.name,
    tagline: l.tagline,
    reach: l.reach,
    primaryCategory: l.primaryCategory,
    address: l.address,
    deliveryLabel: l.deliveryLabel,
    rating: l.rating,
    counts: l.counts,
    fastResponse: l.fastResponse,
    logoUrl: l.logoUrl,
    contact: l.contact,
    hours: l.hours,
    description: l.description,
    serviceArea: l.serviceArea,
    operatingModes: l.operatingModes,
    areaChecked: l.areaChecked,
    urlPath: l.urlPath,
  };
}

/**
 * What the public may see of a listing. The API does this server-side; the mock applies the same rules:
 * unverified contacts are never shown (BL 4.7.8–4.7.9); on Free, Paid extras are hidden, not deleted
 * (BL 4.11.11, 4.13.5, 6.6); a home address is never published (BL 4.4.6–4.4.7); owner-only fields stay private.
 */
export function toPublicListing(l: Listing & ListingOwnerFields): PublicListing {
  const free = l.plan === "FREE";
  const c = l.contact;
  const streetPublic = l.operatingModes.includes("PHYSICAL") || (!!l.address.showStreetPublicly && (l.operatingModes.includes("AT_CUSTOMER") || l.operatingModes.includes("MOBILE_UNIT")));
  return {
    id: l.id, code: l.code, slug: l.slug, name: l.name, tagline: l.tagline, state: l.state, plan: l.plan,
    operatingModes: l.operatingModes, deliveryLabel: l.deliveryLabel, reach: l.reach,
    primaryCategory: l.primaryCategory,
    extraCategories: free ? [] : l.extraCategories,
    address: { ...l.address, street: streetPublic ? l.address.street : undefined },
    serviceArea: l.serviceArea,
    contact: {
      primaryPhone: c.primaryPhone?.verified ? c.primaryPhone : undefined,
      email: c.email?.verified ? c.email : undefined,
      whatsapp: c.whatsapp,
      whatsappVerified: c.whatsappVerified,
      extraPhones: free ? [] : (c.extraPhones ?? []).filter((p) => p.verified),
    },
    description: l.description,
    products: free ? l.products.slice(0, LIMITS.listing.products.FREE) : l.products,
    languages: l.languages,
    hours: l.hours,
    priceRange: l.priceRange,
    amenities: l.amenities,
    links: free ? l.links.slice(0, LIMITS.listing.links.FREE) : l.links,
    faqs: free ? [] : l.faqs,
    yearEstablished: l.yearEstablished,
    employees: l.employees,
    logoUrl: l.logoUrl,
    coverUrl: l.coverUrl,
    photos: free ? l.photos.slice(0, LIMITS.listing.photos.FREE).map((p) => ({ ...p, album: undefined })) : l.photos,
    urlPath: l.urlPath,
    areaChecked: l.areaChecked,
    rating: l.rating,
    counts: l.counts,
    fastResponse: l.fastResponse,
    profileStrength: 0,
    createdAt: l.createdAt,
    updatedAt: l.updatedAt,
    offeringTypes: l.offeringTypes,
    workModes: l.workModes,
    sellsTo: l.sellsTo,
    legalStructure: l.legalStructure,
    albums: free ? [] : l.albums,
    serviceDeclaration: l.serviceDeclaration,
    otherBusinessType: l.otherBusinessType,
    extraOtherTypes: free ? undefined : l.extraOtherTypes,
  };
}
