import type { ItemKind } from "@/types/item";

/**
 * Owner-area routes per kind. Offers and Events have their own sidebar entries; Auctions and Opportunities live
 * under "Auctions & more" (/items). Detail and edit pages sit under their kind's list so the sidebar and the
 * breadcrumb follow the item that is open.
 */
const BASE: Record<ItemKind, string> = {
  OFFER: "/account/business/offers",
  EVENT: "/account/business/events",
  AUCTION: "/account/business/items",
  OPPORTUNITY: "/account/business/items",
};

export const ITEM_LIST_LABEL: Record<ItemKind, string> = { OFFER: "Offers", EVENT: "Events", AUCTION: "Auctions & more", OPPORTUNITY: "Auctions & more" };

export const itemListHref = (kind: ItemKind) => BASE[kind];
export const itemHref = (kind: ItemKind, id: string) => `${BASE[kind]}/${id}`;
export const itemEditHref = (kind: ItemKind, id: string, copy = false) => `${BASE[kind]}/${id}/edit${copy ? "?copy=1" : ""}`;
