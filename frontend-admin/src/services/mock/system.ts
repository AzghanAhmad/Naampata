import type { CacheClear, IndexStatus, MapKey, RateLimitOverride, SearchHealth } from "@/types/system";
import { daysAgo, hoursAgo } from "./helpers";

export const indexStatus: IndexStatus = { state: "Idle", lastRebuildAt: daysAgo(12), lastRebuildBy: "Emily Carter", mismatches: 312 };

export const cacheClears: CacheClear[] = [{ id: "cc-1", scope: "city", value: "Austin", at: hoursAgo(30), by: "Sarah Johnson" }];

export const rateOverrides: RateLimitOverride[] = [
  { id: "ro-1", accountId: "acc-1004", limit: "SEARCHES_PER_MINUTE_ACCOUNT", value: "120", reason: "Accessibility tool sends searches in bursts", at: daysAgo(3), by: "Emily Carter" },
];

export const mapKeys: MapKey[] = [
  { id: "mk-web", label: "Web maps key", maskedKey: "••••••••3f9a", restrictions: "HTTP referrers: naampata.com, *.naampata.com", updatedAt: daysAgo(90), updatedBy: "Emily Carter" },
  { id: "mk-android", label: "Android maps key", maskedKey: "••••••••a21c", restrictions: "Android app: com.naampata.app", updatedAt: daysAgo(90), updatedBy: "Emily Carter" },
  { id: "mk-ios", label: "iOS maps key", maskedKey: "••••••••7d40", restrictions: "iOS bundle: com.naampata.app", updatedAt: daysAgo(90), updatedBy: "Emily Carter" },
];

export const searchHealth: SearchHealth = {
  indexed: 6_120 - 312,
  searchableInDatabase: 6_120,
  requestsPerMinute: 148,
  medianAnswerMs: 180,
  p95AnswerMs: 640,
  failures24h: 7,
  indexLagSeconds: 4,
  cache: { hitRatePercent: 82, clearsFired: 3, warmJobsDone: 24 },
  rateLimitHits: [
    { who: "acc-1004", kind: "account", limit: "SEARCHES_PER_MINUTE_ACCOUNT", hits: 14 },
    { who: "203.0.113.x", kind: "IP", limit: "SEARCHES_PER_MINUTE_IP", hits: 9 },
  ],
  flaggedAccountSearches: [{ accountId: "acc-1009", searches30d: 412, flaggedFor: "Rate-limit abuse" }],
  categoryGaps: [{ words: "drone repair", searches: 37 }, { words: "notary", searches: 21 }],
};

/* ADMIN_LIVE_TRIM: no backend yet. Outside demo mode show no invented numbers, keys or overrides. */
if (process.env.NEXT_PUBLIC_DATA_SOURCE === "api" && !!process.env.NEXT_PUBLIC_API_URL) {
  for (const list of [cacheClears, rateOverrides, mapKeys] as unknown[][]) list.length = 0;
  Object.assign(indexStatus, { lastRebuildAt: null, lastRebuildBy: null, mismatches: 0 });
  Object.assign(searchHealth, {
    indexed: 0, searchableInDatabase: 0, requestsPerMinute: 0, medianAnswerMs: 0, p95AnswerMs: 0, failures24h: 0, indexLagSeconds: 0,
    cache: { hitRatePercent: 0, clearsFired: 0, warmJobsDone: 0 },
    rateLimitHits: [], flaggedAccountSearches: [], categoryGaps: [],
  });
}
