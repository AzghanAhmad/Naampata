import type { SearchQuery, SearchResultPage, Suggestion } from "@/types/search";

/**
 * Screens depend only on this interface (Technical Stack 1.4: every provider must be swappable).
 * Implementations: naampata-api (backend OpenSearch), google (owner request), mock.
 */
export interface SearchProvider {
  readonly id: string;
  search(query: SearchQuery, signal?: AbortSignal): Promise<SearchResultPage>;
  suggest(text: string, countryCode: string, signal?: AbortSignal): Promise<Suggestion[]>;
}
