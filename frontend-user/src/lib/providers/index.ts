import { env } from "@/config/env";
import type { SearchProvider } from "./search-provider";
import { naampataApiSearchProvider } from "./naampata-api.search-provider";
import { googleSearchProvider } from "./google.search-provider";

export type { SearchProvider } from "./search-provider";

export function getSearchProvider(): SearchProvider {
  return env.searchProvider === "google" ? googleSearchProvider : naampataApiSearchProvider;
}
