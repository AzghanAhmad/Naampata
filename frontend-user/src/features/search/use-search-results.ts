"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { searchService } from "@/services/search.service";
import type { SearchFilters, SearchPlace, SearchSort } from "@/types/search";

export function useSearchResults(q: string, place: SearchPlace, filters: SearchFilters, sort: SearchSort) {
  return useInfiniteQuery({
    queryKey: ["search", q, place, filters, sort],
    queryFn: ({ pageParam, signal }) => searchService.search({ q, place, filters, sort, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 60_000,
    // A 4xx (rate limit, stale cursor) is an answer, not a blip; only retry once on server trouble.
    retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 1,
  });
}
