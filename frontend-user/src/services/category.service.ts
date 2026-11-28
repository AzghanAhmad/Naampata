import { api } from "@/lib/api-client";
import { amenityGroups, languageList } from "./mock/categories.data";
import { flattenCategories } from "./mappers";
import type { ApiCategoryNode } from "./api-types";
import type { CategoryRef } from "@/types/listing";

const TTL_MS = 60_000;
let cached: { at: number; value: Promise<CategoryRef[]> } | null = null;

export const categoryService = {
  /** The whole category tree flattened (`path` holds names from the root), read from `GET /categories`. */
  all(): Promise<CategoryRef[]> {
    if (!cached || Date.now() - cached.at > TTL_MS) {
      const value = api.get<ApiCategoryNode[]>("/categories", { anonymous: true, next: { revalidate: 300 } }).then(flattenCategories);
      // A failed read must not stay cached.
      value.catch(() => { if (cached?.value === value) cached = null; });
      cached = { at: Date.now(), value };
    }
    return cached.value;
  },
  async topLevel(): Promise<CategoryRef[]> {
    return (await categoryService.all()).filter((c) => c.path.length === 1);
  },
  /**
   * The picker list. The API holds real categories only; the system "Other" rows (BL 4.3.7) are not part of it.
   * NO BACKEND YET: "Other" categories and typed business types.
   */
  tree(): Promise<CategoryRef[]> {
    return categoryService.all();
  },
  /** NO BACKEND YET: admin-maintained language list (BL 4.10.5). A fixed list is used until the API serves it. */
  async languages(): Promise<string[]> {
    return languageList;
  },
  /** NO BACKEND YET: admin-maintained amenity options (BL 4.14.5). */
  async amenityGroups(): Promise<{ group: string; options: string[] }[]> {
    return amenityGroups;
  },
};

/** "Other" IDs are `${parentId}-other`; the API has no such rows, so this is only ever true for legacy values. */
export const isOtherCategory = (id: string) => id.endsWith("-other");
