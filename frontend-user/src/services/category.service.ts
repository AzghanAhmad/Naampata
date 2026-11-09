import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay } from "./mock/delay";
import { amenityGroups, categories, languageList } from "./mock/categories.data";
import type { CategoryRef } from "@/types/listing";

export const categoryService = {
  all(): Promise<CategoryRef[]> {
    if (useMocks) return delay(categories, 0);
    return api.get("/categories", { next: { revalidate: 3600 } });
  },
  async topLevel(): Promise<CategoryRef[]> {
    return (await categoryService.all()).filter((c) => c.path.length === 1);
  },
  /**
   * The full tree including the system "Other" under every category that has children (BL 4.3.7).
   * The API adds those rows; the mock synthesises them the same way.
   */
  async tree(): Promise<CategoryRef[]> {
    if (useMocks) return withOthers(await categoryService.all());
    return api.get("/categories/tree", { next: { revalidate: 3600 } });
  },
  /** BL 4.10.5: admin-maintained language list. */
  languages(): Promise<string[]> {
    if (useMocks) return delay(languageList, 0);
    return api.get("/languages", { next: { revalidate: 86400 } });
  },
  amenityGroups(): Promise<{ group: string; options: string[] }[]> {
    if (useMocks) return delay(amenityGroups, 0);
    return api.get("/amenities", { next: { revalidate: 3600 } });
  },
};

/** "Other" IDs are `${parentId}-other`; an Other is never renamed, moved or deleted (BL 4.3.7). */
export const isOtherCategory = (id: string) => id.endsWith("-other");

function withOthers(cats: CategoryRef[]): CategoryRef[] {
  const hasChildren = (c: CategoryRef) => cats.some((x) => x.path.length === c.path.length + 1 && x.path.slice(0, c.path.length).join("/") === c.path.join("/"));
  const others = cats.filter(hasChildren).map((p) => ({ id: `${p.id}-other`, name: "Other", path: [...p.path, "Other"], slug: `${p.slug}-other` }));
  return [...cats, ...others];
}
