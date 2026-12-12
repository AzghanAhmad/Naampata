import { Injectable } from "@nestjs/common";
import { AnalyticsEventType } from "@prisma/client";
import { AnalyticsService } from "../analytics/analytics.service";
import { PaginatedResult, paginated } from "../common/utils/pagination";
import type { Principal } from "../common/interfaces/principal";
import { SearchQueryDto, SuggestQueryDto } from "./dto/search-query.dto";
import { SearchProvider } from "./search.provider";
import type { SearchQuery } from "./search.types";

/** The one search service every feature asks (S 1.3). Which engine answers is decided by the injected provider. */
@Injectable()
export class SearchService {
  constructor(
    private readonly provider: SearchProvider,
    private readonly analytics: AnalyticsService,
  ) {}

  async search(dto: SearchQueryDto, principal?: Principal, viewerKey?: string) {
    const query: SearchQuery = {
      text: dto.q?.trim() || undefined,
      categoryId: dto.categoryId,
      countryCode: dto.countryCode?.toUpperCase(),
      cityId: dto.cityId,
      regionId: dto.regionId,
      lat: dto.lat,
      lng: dto.lng,
      radiusKm: dto.radiusKm,
      priceRange: dto.priceRange,
      openNow: dto.openNow,
      onlineNow: dto.onlineNow,
      area: dto.area?.trim() || undefined,
      amenities: dto.amenities,
      workModes: dto.workModes,
      sellsTo: dto.sellsTo,
      experience: dto.experience,
      includeOtherCities: dto.includeOtherCities,
      sort: dto.sort,
      page: dto.page,
      limit: dto.limit,
    };
    const result = await this.provider.search(query);

    // Counting a search must never slow it down or fail it.
    const userId = principal?.type === "USER" ? principal.id : undefined;
    try {
      this.analytics.track({
        type: AnalyticsEventType.SEARCH,
        userId,
        viewerKey: userId ?? viewerKey?.slice(0, 100),
        query: query.text,
        categoryId: query.categoryId,
        countryCode: query.countryCode,
        resultCount: result.total,
      });
    } catch {
      /* analytics is best effort */
    }
    const base = paginated(result.items, result.total, dto);
    // Facets and the correction ride in `meta`, next to the paging numbers.
    return new PaginatedResult(base.data, { ...base.meta, facets: result.facets, didYouMean: result.didYouMean, corrected: result.corrected } as typeof base.meta);
  }

  suggest(dto: SuggestQueryDto) {
    return this.provider.suggest(dto.q.trim(), dto.countryCode);
  }
}
