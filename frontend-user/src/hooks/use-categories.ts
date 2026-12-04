"use client";

import { useQuery } from "@tanstack/react-query";
import { categoryService } from "@/services/category.service";
import type { CategoryRef } from "@/types/listing";

/** The one query key every screen shares, so a category change shows everywhere after a single fetch. */
export const CATEGORIES_KEY = ["categories"] as const;

/** Every business category (the whole tree, flattened). Ids are the stored value everywhere; names are display only. */
export function useCategories() {
  return useQuery({ queryKey: CATEGORIES_KEY, queryFn: categoryService.all, staleTime: 5 * 60_000 });
}

/** Resolves an id to its category, or undefined while loading / unknown. */
export function useCategoryLookup() {
  const q = useCategories();
  const byId = new Map<string, CategoryRef>((q.data ?? []).map((c) => [c.id, c]));
  return { ...q, byId, get: (id?: string | null) => (id ? byId.get(id) : undefined) };
}
