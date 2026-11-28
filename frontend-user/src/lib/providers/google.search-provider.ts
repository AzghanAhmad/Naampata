import { api } from "@/lib/api-client";
import type { SearchProvider } from "./search-provider";
import type { SearchQuery, SearchResultPage, Suggestion } from "@/types/search";

/**
 * DECISION(spec-conflict): the project owner asked for search through a Google API, while the
 * Search System spec (S 1.5) and Technical Stack 4.2 state search runs on NAAMPATA's own
 * OpenSearch and "no paid search API is ever called". This provider exists so the owner's choice
 * can be switched on with NEXT_PUBLIC_SEARCH_PROVIDER=google without touching any screen.
 * The Google key is a server secret, so the browser calls a backend proxy endpoint, never Google
 * directly; the backend maps Google's response into SearchResultPage.
 */
// NO BACKEND YET: the API has no Google proxy endpoints; this path is only used when NEXT_PUBLIC_SEARCH_PROVIDER=google.
export const googleSearchProvider: SearchProvider = {
  id: "google",
  search(query: SearchQuery, signal?: AbortSignal) {
    return api.post<SearchResultPage>("/search/providers/google", query, { signal });
  },
  suggest(text: string, countryCode: string, signal?: AbortSignal) {
    return api.get<Suggestion[]>("/search/providers/google/suggest", { query: { q: text, country: countryCode }, signal });
  },
};
