import { BadGatewayException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../../config/configuration";
import { fetchJson } from "../http";
import { GoogleSearchPage, sanitiseGoogleResponse } from "./google-response";

const ENDPOINT = "https://www.googleapis.com/customsearch/v1";
const SAFE_MESSAGE = "Search is temporarily unavailable. Please try again shortly.";
/** Google serves at most 100 results; `start` may not pass 91 with 10 per page. */
const MAX_START = 91;

/** The only place that talks to Google's Programmable Search API. The key stays inside this class. */
@Injectable()
export class GoogleSearchService {
  private readonly logger = new Logger(GoogleSearchService.name);
  private readonly apiKey: string;
  private readonly engineId: string;

  constructor(config: ConfigService<AppConfig, true>) {
    const search = config.get("search", { infer: true });
    this.apiKey = search.googleApiKey;
    this.engineId = search.googleEngineId;
  }

  get configured(): boolean {
    return !!this.apiKey && !!this.engineId;
  }

  async search(query: string, page: number, limit: number): Promise<GoogleSearchPage> {
    if (!this.configured) {
      this.logger.error("Google search selected but GOOGLE_API_KEY or GOOGLE_SEARCH_ENGINE_ID is missing");
      throw new BadGatewayException(SAFE_MESSAGE);
    }
    const num = Math.min(10, Math.max(1, limit));
    const start = Math.min(MAX_START, (page - 1) * num + 1);
    const params = new URLSearchParams({ key: this.apiKey, cx: this.engineId, q: query.slice(0, 100), num: String(num), start: String(start) });
    try {
      return sanitiseGoogleResponse(await fetchJson(`${ENDPOINT}?${params.toString()}`));
    } catch (e) {
      // Log the class of failure only: never the URL (it holds the key) and never the upstream body.
      this.logger.warn(`Google search failed: ${(e as Error).constructor.name} ${(e as { status?: number }).status ?? ""}`.trim());
      throw new BadGatewayException(SAFE_MESSAGE);
    }
  }
}
