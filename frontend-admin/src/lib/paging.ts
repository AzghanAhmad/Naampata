import type { Page } from "@/lib/api-client";
import type { CursorPage } from "@/types/common";

/**
 * The tables page with a "cursor" (useCursor) while the API pages by number. The cursor is simply the next page
 * number as text, so the table components keep working and the server still does all the paging.
 */
export function pageOfCursor(cursor: string | undefined): number {
  const n = Number(cursor);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function toCursorPage<T, R>(page: Page<T>, map: (row: T) => R): CursorPage<R> {
  const { meta } = page;
  return {
    items: page.items.map(map),
    nextCursor: meta.page < meta.totalPages ? String(meta.page + 1) : null,
    total: meta.total,
  };
}
