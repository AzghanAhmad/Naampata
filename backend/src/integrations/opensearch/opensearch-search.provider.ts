import { BadGatewayException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../../config/configuration";
import { fetchJson } from "../http";
import { SearchProvider } from "../../search/search.provider";
import { SearchQuery, SearchResultItem, SearchResultPage, SearchSort, SearchSuggestion } from "../../search/search.types";
import { haversineKm } from "../../search/geo";

const INDEX = "businesses";
const SAFE_MESSAGE = "Search is temporarily unavailable. Please try again shortly.";

interface Hit {
  _id: string;
  _source?: Record<string, unknown>;
}

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/**
 * Production engine per the Technical Stack. This class only READS an index called `businesses`; building and
 * refreshing that index (one document per LIVE business) belongs to a separate indexing job. Expected fields: id,
 * slug, publicPath, name, tagline, products, categoryIds, categoryName, countryCode, cityId, cityName, area,
 * location{lat,lon}, priceRange, ratingAverage, ratingCount, publishedAt, thumbnailUrl.
 * "Open now" depends on live hours in each business's time zone and is not evaluated in the index yet.
 */
@Injectable()
export class OpenSearchSearchProvider extends SearchProvider {
  private readonly logger = new Logger(OpenSearchSearchProvider.name);
  private readonly baseUrl: string;

  constructor(config: ConfigService<AppConfig, true>) {
    super();
    this.baseUrl = config.get("search", { infer: true }).opensearchUrl.replace(/\/+$/, "");
  }

  /** Builds the request body; exposed for tests so the query shape can be asserted without a server. */
  buildBody(q: SearchQuery): Record<string, unknown> {
    const must: unknown[] = [];
    const filter: unknown[] = [{ term: { status: "LIVE" } }];
    const text = q.text?.trim();
    if (text) must.push({ multi_match: { query: text, fields: ["name^5", "products^3", "categoryName^3", "tagline^2", "area"], fuzziness: "AUTO", operator: "and" } });
    if (q.categoryId) filter.push({ term: { categoryIds: q.categoryId } });
    if (q.countryCode) filter.push({ term: { countryCode: q.countryCode.toUpperCase() } });
    if (q.cityId && !q.includeOtherCities) filter.push({ term: { cityId: q.cityId } });
    if (q.priceRange?.length) filter.push({ terms: { priceRange: q.priceRange } });
    const hasPoint = q.lat != null && q.lng != null;
    if (hasPoint && !q.includeOtherCities) filter.push({ geo_distance: { distance: `${q.radiusKm}km`, location: { lat: q.lat, lon: q.lng } } });

    const sort: unknown[] = [];
    if (q.sort === SearchSort.NEAREST && hasPoint) sort.push({ _geo_distance: { location: { lat: q.lat, lon: q.lng }, order: "asc", unit: "km" } });
    else if (q.sort === SearchSort.RATING) sort.push({ ratingAverage: "desc" }, { ratingCount: "desc" });
    else if (q.sort === SearchSort.REVIEWS) sort.push({ ratingCount: "desc" });
    else if (q.sort === SearchSort.NEWEST) sort.push({ publishedAt: "desc" });
    else sort.push("_score");
    sort.push({ id: "asc" }); // a stable end to every sort so pages never repeat or skip a result (S 4.4.8)

    return { from: (q.page - 1) * q.limit, size: q.limit, track_total_hits: true, query: { bool: { must: must.length ? must : [{ match_all: {} }], filter } }, sort };
  }

  async search(q: SearchQuery): Promise<SearchResultPage> {
    const body = await this.post(`/${INDEX}/_search`, this.buildBody(q));
    const hits = (body?.["hits"] as { total?: { value?: number }; hits?: Hit[] } | undefined) ?? {};
    const items = (hits.hits ?? []).map((h) => this.toItem(h, q));
    return { items, total: hits.total?.value ?? items.length, page: q.page, limit: q.limit };
  }

  async suggest(text: string, countryCode?: string): Promise<SearchSuggestion[]> {
    const filter: unknown[] = [{ term: { status: "LIVE" } }];
    if (countryCode) filter.push({ term: { countryCode: countryCode.toUpperCase() } });
    const body = await this.post(`/${INDEX}/_search`, { size: 5, _source: ["name", "slug"], query: { bool: { must: [{ match_phrase_prefix: { name: text } }], filter } } });
    const hits = ((body?.["hits"] as { hits?: Hit[] } | undefined)?.hits ?? []) as Hit[];
    return hits.flatMap((h) => {
      const name = str(h._source?.["name"]);
      return name ? [{ type: "business" as const, text: name, slug: str(h._source?.["slug"]) ?? undefined }] : [];
    });
  }

  private toItem(h: Hit, q: SearchQuery): SearchResultItem {
    const s = h._source ?? {};
    const loc = s["location"] as { lat?: number; lon?: number } | undefined;
    const hasPoint = q.lat != null && q.lng != null;
    const distance = hasPoint && typeof loc?.lat === "number" && typeof loc.lon === "number" ? haversineKm(q.lat as number, q.lng as number, loc.lat, loc.lon) : null;
    let group: SearchResultItem["group"] = null;
    if (hasPoint || q.cityId) {
      const inCity = q.cityId ? s["cityId"] === q.cityId : true;
      const inRadius = hasPoint ? distance !== null && distance <= q.radiusKm : true;
      group = inCity && inRadius ? "NEARBY" : "ALSO_AVAILABLE";
    }
    return {
      id: str(s["id"]) ?? h._id,
      slug: str(s["slug"]),
      publicPath: str(s["publicPath"]),
      name: str(s["name"]) ?? "",
      tagline: str(s["tagline"]),
      categoryName: str(s["categoryName"]),
      area: str(s["area"]),
      cityName: str(s["cityName"]),
      countryCode: str(s["countryCode"]),
      thumbnailUrl: str(s["thumbnailUrl"]),
      ratingAverage: num(s["ratingAverage"]),
      ratingCount: num(s["ratingCount"]),
      priceRange: str(s["priceRange"]),
      openNow: null,
      distanceKm: group === "NEARBY" && distance !== null ? Math.round(distance * 10) / 10 : null,
      group,
    };
  }

  private async post(path: string, body: unknown): Promise<Record<string, unknown> | undefined> {
    if (!this.baseUrl) {
      this.logger.error("OpenSearch selected but OPENSEARCH_URL is empty");
      throw new BadGatewayException(SAFE_MESSAGE);
    }
    try {
      return (await fetchJson(`${this.baseUrl}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })) as Record<string, unknown>;
    } catch (e) {
      this.logger.warn(`OpenSearch request failed: ${(e as Error).constructor.name}`);
      throw new BadGatewayException(SAFE_MESSAGE);
    }
  }
}
