import type { OwnerListing } from "@/services/business.service";

export interface StrengthItem {
  step: number;
  label: string;
  why: string;
  filled: boolean;
  anchor: string;
}

const has = (v: unknown) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== "");

/**
 * BL 12.7: Profile Strength counts Part 2 steps 9–20 equally; a step is filled when one value is saved.
 * A checklist, never public.
 * TODO(spec): BL 12.7 asks for one plain line per step but words only the photos line (BL 10.5); the others await copy review.
 */
export function profileStrength(l: OwnerListing): { percent: number; items: StrengthItem[] } {
  const items: StrengthItem[] = [
    { step: 9, label: "Products", why: "Customers search for what you sell.", filled: has(l.products), anchor: "products" },
    { step: 10, label: "Business hours", why: "Shows customers when you're open.", filled: !!l.hours?.days.some((d) => d.open24h || d.ranges.length > 0), anchor: "hours" },
    { step: 11, label: "Description & languages", why: "Tells customers who you are.", filled: has(l.description) || has(l.languages), anchor: "about" },
    { step: 12, label: "Photos", why: "Listings with photos get more calls.", filled: has(l.logoUrl) || has(l.coverUrl) || has(l.photos), anchor: "photos" },
    { step: 13, label: "Price range", why: "Lets customers filter by price.", filled: has(l.priceRange), anchor: "price" },
    { step: 14, label: "Amenities", why: "Answers questions before customers ask.", filled: has(l.amenities), anchor: "amenities" },
    { step: 15, label: "What you offer", why: "Helps customers understand your business.", filled: has(l.offeringTypes), anchor: "offer" },
    { step: 16, label: "How you work", why: "Feeds the How they work filter.", filled: has(l.workModes) || has(l.legalStructure), anchor: "work" },
    { step: 17, label: "Who you sell to", why: "Feeds the Who they sell to filter.", filled: has(l.sellsTo), anchor: "sells" },
    { step: 18, label: "Experience & team", why: "Shows how long you've been trading.", filled: has(l.yearEstablished) || has(l.employees), anchor: "experience" },
    { step: 19, label: "Website & links", why: "Lets customers find you elsewhere.", filled: has(l.links), anchor: "links" },
    { step: 20, label: "FAQs", why: "Answers common questions in your own words.", filled: has(l.faqs), anchor: "faqs" },
  ];
  const filled = items.filter((i) => i.filled).length;
  return { percent: Math.round((filled / items.length) * 100), items };
}
