import type { ListId } from "@/types/setting";
import type { PermissionKey } from "@/types/permission";

export interface ListMeta {
  id: ListId;
  group: "Content lists" | "Domains" | "Catalogue" | "Categories";
  permission: PermissionKey;
  canAdd: boolean;
  canRemove: boolean;
  /** Category lists only: a system-made category can be renamed (AP 4.10.1, BL 4.3.15). */
  canRename?: boolean;
  placeholder: string;
}

/**
 * The editors behind /lists. The five lists of Rulebook 1.4.2 (domains split into two, AP 4.9),
 * plus the List Manager catalogue tasks from AP 6.2.
 */
export const LIST_META: ListMeta[] = [
  { id: "banned-words", group: "Content lists", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "Word or phrase" },
  { id: "regulated-products", group: "Content lists", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "Product" },
  { id: "not-a-product", group: "Content lists", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "Word" },
  { id: "synonyms", group: "Content lists", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "word = synonym (place aliases too)" },
  { id: "link-domains", group: "Domains", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "example.com" },
  { id: "disposable-email-domains", group: "Domains", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "example.com" },
  // BL 4.13.8: a List Manager may only REMOVE a name from the suggestion pool.
  { id: "product-suggestions", group: "Catalogue", permission: "settings.manage", canAdd: false, canRemove: true, placeholder: "" },
  // BL 11.8: a language may be ADDED to the business-language list.
  // TODO(spec): BL 11.8 says nothing about removing a business language; removal is not offered.
  { id: "business-languages", group: "Catalogue", permission: "settings.manage", canAdd: true, canRemove: false, placeholder: "Language" },
  { id: "photo-exceptions", group: "Catalogue", permission: "settings.manage", canAdd: true, canRemove: true, placeholder: "Business category · banned-goods label" },
  // AP 6.2 / Rulebook 14.6: category lists and the opportunity type list are Super Admin only.
  { id: "business-categories", group: "Categories", permission: "settings.manage", canAdd: true, canRemove: true, canRename: true, placeholder: "Business category" },
  { id: "product-categories", group: "Categories", permission: "settings.manage", canAdd: true, canRemove: true, canRename: true, placeholder: "Product category" },
  { id: "item-categories", group: "Categories", permission: "settings.manage", canAdd: true, canRemove: true, canRename: true, placeholder: "Item category" },
  { id: "auction-categories", group: "Categories", permission: "settings.manage", canAdd: true, canRemove: true, canRename: true, placeholder: "Auction category" },
  { id: "opportunity-types", group: "Categories", permission: "settings.manage", canAdd: true, canRemove: true, canRename: true, placeholder: "Opportunity type" },
];

export function listMeta(id: string): ListMeta | undefined {
  return LIST_META.find((l) => l.id === id);
}

export const DOMAIN_PATTERN = /^(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
