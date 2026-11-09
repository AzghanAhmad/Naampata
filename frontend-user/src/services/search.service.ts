import { getSearchProvider } from "@/lib/providers";
import type { SearchQuery, Suggestion } from "@/types/search";

const RECENT_KEY = "naampata.recentSearches";
const RECENT_MAX = 10;

export const searchService = {
  search: (query: SearchQuery, signal?: AbortSignal) => getSearchProvider().search(query, signal),
  suggest: (text: string, countryCode: string, signal?: AbortSignal): Promise<Suggestion[]> => getSearchProvider().suggest(text, countryCode, signal),

  // TODO(spec): recent searches for signed-in accounts may be stored server-side; Search S only fixes the count (10).
  recent(): string[] {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  },
  addRecent(q: string) {
    const text = q.trim();
    if (!text) return;
    try {
      const next = [text, ...searchService.recent().filter((r) => r !== text)].slice(0, RECENT_MAX);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  },
  removeRecent(q: string) {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(searchService.recent().filter((r) => r !== q)));
    } catch {
      /* storage unavailable */
    }
  },
  clearRecent() {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};
