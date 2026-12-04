import type { CategoryRef } from "@/types/listing";

/** `/search?cat=<id>`: the one way every tile and link filters by category (the id, never the name). */
export const categoryHref = (c: Pick<CategoryRef, "id">) => `/search?cat=${encodeURIComponent(c.id)}`;

export const topLevel = (all: CategoryRef[]) => all.filter((c) => c.path.length === 1);

export const childrenOf = (all: CategoryRef[], parent: CategoryRef) =>
  all.filter((c) => c.path.length === parent.path.length + 1 && parent.path.every((p, i) => c.path[i] === p));

/** Up to `n` sub-categories, taken round-robin across the top-level ones so the tiles cover every area. Falls back to top-level ones. */
export function homeTiles(all: CategoryRef[], n = 20): CategoryRef[] {
  const groups = topLevel(all).map((p) => childrenOf(all, p)).filter((g) => g.length > 0);
  const out: CategoryRef[] = [];
  for (let i = 0; out.length < n && groups.some((g) => i < g.length); i++) {
    for (const g of groups) if (i < g.length && out.length < n) out.push(g[i]);
  }
  return out.length ? out : topLevel(all).slice(0, n);
}
