import { ApiError } from "@/lib/api-client";
import type { CursorPage } from "@/types/common";

/** Simulated network latency so loading states are exercised during development. */
export function delay<T>(value: T, ms = 350): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), ms));
}

export function fail(status: number, code: string, message: string): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new ApiError(status, code, message)), 300));
}

/** Keyset pagination over an in-memory array, mirroring the API's "after this ID" contract. */
export function paginate<T extends { id: string }>(items: T[], cursor: string | undefined, limit = 20): CursorPage<T> {
  const start = cursor ? items.findIndex((i) => i.id === cursor) + 1 : 0;
  const page = items.slice(start, start + limit);
  const last = page[page.length - 1];
  return {
    items: page,
    nextCursor: start + limit < items.length && last ? last.id : null,
    total: items.length,
  };
}
