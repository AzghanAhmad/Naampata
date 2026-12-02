import type { ListingKind } from "@prisma/client";

export type ListBacking = "entries" | "businessCategory" | "listingCategory";

export interface ListDef {
  id: string;
  name: string;
  description: string;
  specRef: string;
  backing: ListBacking;
  /** listingCategory lists: the listing kinds the list covers. */
  kinds?: ListingKind[];
  canAdd: boolean;
  canRemove: boolean;
  canRename: boolean;
  /** "domain" values must look like example.com; "pair" values like `A = B` or `A · B`. */
  format?: "domain" | "pair";
  /** Launch entries written once, the first time the list is opened. */
  defaults?: string[];
}

/** The editable lists of the admin panel (AP 6.2, Rulebook 1.4.2). Ids match frontend-admin/src/constants/lists.ts. */
export const LIST_DEFS: ListDef[] = [
  { id: "banned-words", name: "Banned words", description: "Words that block or hide content.", specRef: "Rulebook 1.4.2", backing: "entries", canAdd: true, canRemove: true, canRename: false },
  { id: "regulated-products", name: "Regulated products", description: "Products that need extra checks or are not allowed.", specRef: "Rulebook 1.4.2", backing: "entries", canAdd: true, canRemove: true, canRename: false },
  { id: "link-domains", name: "Link domains", description: "Blocked domains for links in content.", specRef: "SF 2.2.2", backing: "entries", canAdd: true, canRemove: true, canRename: false, format: "domain" },
  {
    id: "disposable-email-domains",
    name: "Disposable-email domains",
    description: "Email domains refused at sign-up.",
    specRef: "TS 6.4",
    backing: "entries",
    canAdd: true,
    canRemove: true,
    canRename: false,
    format: "domain",
    defaults: ["mailinator.com", "10minutemail.com", "guerrillamail.com", "tempmail.dev", "yopmail.com"],
  },
  { id: "not-a-product", name: "“Not a product” list", description: "Words never treated as product names.", specRef: "Rulebook 1.4.2", backing: "entries", canAdd: true, canRemove: true, canRename: false, defaults: ["sale", "discount", "new", "best"] },
  { id: "synonyms", name: "Synonyms", description: "Search synonyms, including place aliases.", specRef: "S 11.1.1, Rulebook 4.4.7.1", backing: "entries", canAdd: true, canRemove: true, canRename: false, format: "pair" },
  { id: "product-suggestions", name: "Product suggestion pool", description: "Product names offered as suggestions. List Managers may remove a name.", specRef: "BL 4.13.8", backing: "entries", canAdd: false, canRemove: true, canRename: false },
  {
    id: "business-languages",
    name: "Business languages",
    description: "Languages a business can say it speaks.",
    specRef: "BL 11.8",
    backing: "entries",
    canAdd: true,
    canRemove: false,
    canRename: false,
    defaults: ["English", "Urdu", "Hindi", "Punjabi", "Arabic", "Spanish", "French", "Chinese"],
  },
  { id: "photo-exceptions", name: "Photo exceptions", description: "Business category and banned-goods label pairs allowed in photos.", specRef: "SF 2.3.7", backing: "entries", canAdd: true, canRemove: true, canRename: false, format: "pair" },
  { id: "business-categories", name: "Business categories", description: "The business category list. System-made categories (BL 4.3.15) can be renamed here.", specRef: "Rulebook 14.6, BL 4.3.15", backing: "businessCategory", canAdd: true, canRemove: true, canRename: true },
  {
    id: "product-categories",
    name: "Product categories",
    description: "Categories products are filed under.",
    specRef: "Rulebook 14.6",
    backing: "entries",
    canAdd: true,
    canRemove: true,
    canRename: true,
    defaults: ["Food and drink", "Clothing and shoes", "Phones and electronics", "Health and beauty", "Home and garden"],
  },
  { id: "item-categories", name: "Item categories", description: "Categories for Offers, Events, Auctions and Requests.", specRef: "Rulebook 14.6", backing: "listingCategory", kinds: ["OFFER", "EVENT"], canAdd: true, canRemove: true, canRename: true },
  { id: "auction-categories", name: "Auction categories", description: "Hiding a category keeps it on existing auctions; it is just no longer offered for new ones.", specRef: "AU 11.2", backing: "listingCategory", kinds: ["AUCTION"], canAdd: true, canRemove: true, canRename: true },
  { id: "opportunity-types", name: "Opportunity types", description: "The Business Opportunity type list.", specRef: "Rulebook 14.6", backing: "listingCategory", kinds: ["OPPORTUNITY"], canAdd: true, canRemove: true, canRename: true },
];

export const LIST_BY_ID = new Map(LIST_DEFS.map((d) => [d.id, d]));

export const DOMAIN_PATTERN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/** Emergency switches (AP 11.4). */
export const EMERGENCY_SWITCHES = ["chat", "admin_logins", "marketing"] as const;
export type EmergencySwitch = (typeof EMERGENCY_SWITCHES)[number];

/** Keys of the AdminDocument table. */
export const DOC = {
  reasons: (id: string) => `reasons:${id}`,
  template: (id: string) => `template:${id}`,
  legal: (id: string) => `legal:${id}`,
  emergency: "emergency",
  seeded: (listId: string) => `seeded:${listId}`,
};
