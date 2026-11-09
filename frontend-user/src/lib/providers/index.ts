import { env, useMocks } from "@/config/env";
import type { SearchProvider } from "./search-provider";
import { mockSearchProvider } from "./mock.search-provider";
import { naampataApiSearchProvider } from "./naampata-api.search-provider";
import { googleSearchProvider } from "./google.search-provider";

export type { SearchProvider } from "./search-provider";

export function getSearchProvider(): SearchProvider {
  if (useMocks) return mockSearchProvider;
  return env.searchProvider === "google" ? googleSearchProvider : naampataApiSearchProvider;
}
