import { Injectable } from "@nestjs/common";
import { SearchProvider } from "../../search/search.provider";
import type { SearchQuery, SearchResultItem, SearchResultPage, SearchSuggestion } from "../../search/search.types";
import { GoogleSearchService } from "./google-search.service";

/**
 * Web search through Google, for deployments that prefer it to the local index. Results live outside NAAMPATA, so
 * they carry `externalUrl` and no NAAMPATA id; filters other than the text cannot be honoured by this engine.
 */
@Injectable()
export class GoogleSearchProvider extends SearchProvider {
  constructor(private readonly google: GoogleSearchService) {
    super();
  }

  async search(q: SearchQuery): Promise<SearchResultPage> {
    const page = await this.google.search(q.text?.trim() || "", q.page, q.limit);
    const items = page.results.map(
      (r): SearchResultItem => ({
        id: r.link,
        slug: null,
        publicPath: null,
        name: r.title,
        tagline: r.snippet || null,
        categoryName: null,
        area: null,
        cityName: null,
        countryCode: null,
        thumbnailUrl: null,
        ratingAverage: 0,
        ratingCount: 0,
        priceRange: null,
        openNow: null,
        distanceKm: null,
        group: null,
        externalUrl: r.link,
      }),
    );
    return { items, total: page.total, page: q.page, limit: q.limit };
  }

  /** Google offers no suggest endpoint in this API; returning nothing is correct, not a gap. */
  async suggest(): Promise<SearchSuggestion[]> {
    return [];
  }
}
