import { api } from "@/lib/api-client";
import type { SearchProvider } from "./search-provider";
import type { SearchQuery, SearchResultPage, Suggestion } from "@/types/search";

/** The specified search path: NestJS API backed by OpenSearch (Technical Stack 4.2). */
export const naampataApiSearchProvider: SearchProvider = {
  id: "naampata-api",
  search(query: SearchQuery, signal?: AbortSignal) {
    return api.post<SearchResultPage>("/search", query, { signal });
  },
  suggest(text: string, countryCode: string, signal?: AbortSignal) {
    return api.get<Suggestion[]>("/search/suggest", { query: { q: text, country: countryCode }, signal });
  },
};
