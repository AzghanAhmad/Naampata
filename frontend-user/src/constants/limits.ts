/**
 * Field limits quoted from the specifications. TODO(spec): values marked ADMIN in the Rulebook
 * should eventually be served by the API's settings endpoint rather than shipped in the bundle.
 */
export const LIMITS = {
  email: 254,
  name: { min: 1, max: 50 },
  password: { min: 8, max: 64 },
  searchQuery: 100,
  contact: { subject: 120, message: 2000 },
  copyright: { what: 2000 },
  review: { text: 2000, photos: 5, reply: 1000 },
  chat: { text: 1000, images: 5, liveImages: 1, imageBytes: 5 * 1024 * 1024 },
  request: { title: { min: 5, max: 80 }, description: { min: 20, max: 500 }, budget: 100, photos: 3, categories: 3, cities: 3 },
  listing: {
    name: 100,
    tagline: 150,
    contactPerson: 100,
    otherCategory: { min: 3, max: 50 },
    area: 60,
    street: 200,
    landmark: 100,
    description: { min: 20, max: 2000 },
    product: { min: 3, max: 50 },
    products: { FREE: 5, PAID: 25 },
    photos: { FREE: 3, PAID: 200 },
    links: { FREE: 1, PAID: 10 },
    faqs: 10,
    extraPhones: 5,
    extraCategories: 3,
    phoneLabel: 60,
    linkLabel: 60,
    language: 40,
  },
  item: { title: 80, description: 2000, images: 10, searchTerms: 10, searchTerm: 30 },
  codeLength: 6,
  resendSeconds: 60,
} as const;

/** Business owner limits (BL Steps 12, 18, 20; Rulebook 7.4). */
export const BUSINESS_LIMITS = {
  faqQuestion: 200,
  faqAnswer: 1000,
  albumName: { min: 3, max: 40 },
  yearEstablishedMin: 1800,
  pinMinZoom: 16,
  itemDetailText: 100,
  itemLongText: 500,
  itemShortText: 200,
  itemProductsText: 150,
  opportunityMaxOpenDays: 180,
} as const;

/** Business listing limits added for BL Steps 4, 7, 12 (Rulebook 7.3, AL 7.2). */
export const LISTING_EXTRA_LIMITS = {
  photoBatch: 20,
  photoMaxMb: 15,
  photoMinPx: 250,
  photoAcceptTypes: ["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"],
  areaSuggestions: 5,
  areaSuggestAfterChars: 2,
  productSuggestions: 5,
  productSuggestAfterChars: 3,
  productParentChars: 20,
  responseMinLeads: 5,
  fastResponseMinutes: 60,
} as const;
