/** Response shapes of the NestJS API for the modules this app's business/search/review screens use. */

export type ApiBusinessStatus = "DRAFT" | "PENDING" | "LIVE" | "DEACTIVATED" | "SUSPENDED" | "DORMANT" | "REJECTED" | "DELETED";
export type ApiListingStatus = "DRAFT" | "PENDING" | "SCHEDULED" | "LIVE" | "CANCELLED" | "ENDED" | "ARCHIVED" | "REMOVED" | "DELETED";
export type ApiListingKind = "OFFER" | "EVENT" | "AUCTION" | "OPPORTUNITY";
export type ApiMediaKind = "LOGO" | "COVER" | "GALLERY";

export interface ApiCategoryNode {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  sortOrder: number;
  children: ApiCategoryNode[];
}

export interface ApiCountry {
  code: string;
  name: string;
  slug: string;
}

export interface ApiCity {
  id: string;
  countryCode: string;
  regionId: string | null;
  name: string;
  slug: string;
  latitude: number | null;
  longitude: number | null;
  radiusKm: number | null;
  timeZone: string | null;
  hidden: boolean;
  region: { id: string; name: string } | null;
}

export interface ApiRegion {
  id: string;
  name: string;
}

export interface ApiArea {
  id: string;
  cityId: string;
  name: string;
}

export interface ApiHoursRow {
  dayOfWeek: number;
  open24h: boolean;
  closed: boolean;
  opensAt: string | null;
  closesAt: string | null;
  timeZone: string | null;
}

export interface ApiMedia {
  id: string;
  kind: ApiMediaKind;
  url: string;
  alt: string | null;
  sortOrder: number;
}

export interface ApiBusinessLocation {
  countryCode: string;
  cityId: string | null;
  cityName: string;
  area: string | null;
  street: string | null;
  landmark: string | null;
  showStreetPublicly?: boolean;
  latitude: number | null;
  longitude: number | null;
  plusCode?: string | null;
}

/** Public view and owner view share these; the owner view adds the private fields. */
export interface ApiBusiness {
  id: string;
  slug: string;
  code?: string;
  publicPath: string;
  name: string;
  tagline: string | null;
  description: string | null;
  plan: "FREE" | "PAID";
  status?: ApiBusinessStatus;
  category: { id: string; name: string; slug: string; parentId: string | null } | null;
  contactEmail: string | null;
  contactPhone: string | null;
  whatsapp: string | null;
  website: string | null;
  languages: string[];
  products: string[];
  priceRange: string | null;
  yearEstablished: number | null;
  operatingModes: string[];
  serviceArea: Record<string, unknown> | null;
  ratingAverage: number;
  ratingCount: number;
  responseMinutes?: number | null;
  fastResponse?: boolean;
  rejectedReason?: string | null;
  suspendedReason?: string | null;
  publishedAt: string | null;
  createdAt?: string;
  updatedAt?: string;
  myRole?: string | null;
  location: ApiBusinessLocation | null;
  hours: ApiHoursRow[];
  media: ApiMedia[];
}

export interface ApiBusinessMember {
  id: string;
  role: "OWNER" | "MANAGER" | "STAFF";
  userId: string;
  user?: { id: string; displayName?: string | null; email?: string | null } | null;
}

export interface ApiListing {
  id: string;
  businessId: string;
  kind: ApiListingKind;
  slug: string;
  title: string;
  description: string;
  status: ApiListingStatus;
  categoryId: string | null;
  reachLevel: string | null;
  reachPlace: string | null;
  reachCountries?: string[];
  reachCityOther?: string | null;
  visibleFrom: string | null;
  visibleUntil: string | null;
  startsAt: string | null;
  endsAt: string | null;
  daysBought: number;
  daysUsed: number;
  searchTerms: string[];
  details: Record<string, unknown> | null;
  removedReason?: string | null;
  createdAt: string;
  updatedAt: string;
  media: { id: string; url: string; alt: string | null; sortOrder: number }[];
  business: {
    id: string;
    name: string;
    slug: string;
    location: { countryCode: string; cityId: string | null; cityName: string; area: string | null } | null;
  };
}

export interface ApiSearchItem {
  id: string;
  slug: string | null;
  publicPath: string | null;
  name: string;
  tagline: string | null;
  categoryName: string | null;
  categoryId?: string | null;
  area: string | null;
  cityName: string | null;
  countryCode: string | null;
  thumbnailUrl: string | null;
  ratingAverage: number;
  ratingCount: number;
  responseMinutes?: number | null;
  fastResponse?: boolean;
  priceRange: string | null;
  openNow: boolean | null;
  distanceKm: number | null;
  group: "NEARBY" | "ALSO_AVAILABLE" | null;
  /** Public contact values (a number hidden after reports is already left out). */
  contact?: { phone: string | null; whatsapp: string | null; email: string | null };
}

export interface ApiSearchFacets {
  priceRange: Record<string, number>;
  amenities: Record<string, number>;
  workModes: Record<string, number>;
  sellsTo: Record<string, number>;
  experience: { "5": number; "10": number };
  openNow: number;
}

export interface ApiSuggestion {
  type: "didYouMean" | "business" | "category" | "product" | "popular";
  text: string;
  query?: string;
  categoryId?: string;
  slug?: string;
}

export interface ApiReview {
  id: string;
  authorId: string;
  businessId: string | null;
  listingId: string | null;
  rating: number;
  body: string | null;
  status: "CHECKING" | "PUBLISHED" | "REMOVED" | "DELETED";
  createdAt: string;
  editedAt: string | null;
  author: { id: string; displayName: string | null };
  photos: { id: string; url: string }[];
  reply: { id: string; body: string; createdAt: string; updatedAt: string } | null;
  helpfulCount: number;
  markedHelpful: boolean;
  business?: { id: string; name: string; slug: string } | null;
  listing?: { id: string; title: string; slug: string } | null;
}
