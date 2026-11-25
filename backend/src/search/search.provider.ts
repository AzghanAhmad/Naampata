import type { SearchQuery, SearchResultPage, SearchSuggestion } from "./search.types";

/**
 * The one seam between NAAMPATA and a search engine (Technical Stack: providers must be swappable).
 * Nothing outside `src/search` and `src/integrations` may import a concrete provider; features ask SearchService.
 * An abstract class (not an interface) so Nest can use it as an injection token.
 */
export abstract class SearchProvider {
  abstract search(query: SearchQuery): Promise<SearchResultPage>;
  abstract suggest(text: string, countryCode?: string): Promise<SearchSuggestion[]>;
}
