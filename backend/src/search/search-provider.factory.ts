import type { SearchProvider } from "./search.provider";

export type SearchProviderName = "database" | "google" | "opensearch";

/**
 * Switching engines is a configuration change (SEARCH_PROVIDER), never a code change: every engine sits behind
 * SearchProvider. An unknown value falls back to the database so a typo cannot take search offline.
 */
export function selectSearchProvider(name: string, providers: Record<SearchProviderName, SearchProvider>): SearchProvider {
  return providers[name as SearchProviderName] ?? providers.database;
}
