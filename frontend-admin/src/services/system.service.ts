import { api, ApiError } from "@/lib/api-client";
import type { CacheClear, IndexStatus, MapKey, RateLimitOverride, SearchHealth } from "@/types/system";
import { delay, fail } from "./mock/delay";
import { cacheClears, indexStatus, mapKeys, rateOverrides, searchHealth } from "./mock/system";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

/**
 * Super Admin system controls (AP 11.2, AP 6.2): search rebuild, cache, rate-limit overrides, map keys.
 *
 * NO BACKEND YET: the API has no search index, search cache, rate-limit override or map-key endpoint. Every function here
 * works on the sample data in services/mock/system.ts, whatever NEXT_PUBLIC_DATA_SOURCE says, and calls no endpoint
 * (the one exception is the account check below, which uses the real accounts API).
 */
export const systemService = {
  async indexStatus(): Promise<IndexStatus> {
    return delay(indexStatus);
  },

  /** S 11.4: start a full rebuild. The panel never ranks anything (S 11.3.1). */
  async rebuildIndex(): Promise<IndexStatus> {
    if (indexStatus.state === "Rebuilding") return fail(409, "IN_PROGRESS", "A rebuild is already running.");
    indexStatus.state = "Rebuilding";
    indexStatus.lastRebuildAt = new Date().toISOString();
    indexStatus.lastRebuildBy = currentActor().name;
    recordAudit({ action: "Search index rebuild started", target: "Search index" });
    // The sample finishes the rebuild a few seconds later so the screen shows both states.
    setTimeout(() => {
      indexStatus.state = "Idle";
      indexStatus.mismatches = 0;
    }, 5_000);
    return delay(indexStatus);
  },

  async cacheClears(): Promise<CacheClear[]> {
    return delay(cacheClears);
  },

  /** S 11.1.1: one city or one category per clear, logged. */
  async clearCache(scope: "city" | "category", value: string): Promise<CacheClear> {
    const row: CacheClear = { id: nextId("cc"), scope, value, at: new Date().toISOString(), by: currentActor().name };
    cacheClears.unshift(row);
    recordAudit({ action: "Search cache cleared", target: `${scope === "city" ? "City" : "Category"} ${value}` });
    return delay(row);
  },

  /** S 11.2: read-only health screens. */
  async searchHealth(): Promise<SearchHealth> {
    return delay(searchHealth);
  },

  async rateOverrides(): Promise<RateLimitOverride[]> {
    return delay(rateOverrides);
  },

  /** S 11.1.1: one account at a time, with a reason, logged. The account must exist in the real accounts API. */
  async addRateOverride(input: { accountId: string; limit: string; value: string; reason: string }): Promise<RateLimitOverride> {
    const accountId = input.accountId.trim();
    try {
      await api.get<unknown>(`/admin/users/${encodeURIComponent(accountId)}`);
    } catch (e) {
      // 404 = no such account; 400 = not even an ID. Anything else (403, 5xx) is shown as it is.
      if (e instanceof ApiError && (e.status === 404 || e.status === 400)) return fail(404, "NO_ACCOUNT", "No account has this ID.");
      throw e;
    }
    const row: RateLimitOverride = { id: nextId("ro"), ...input, accountId, at: new Date().toISOString(), by: currentActor().name };
    rateOverrides.unshift(row);
    recordAudit({ action: "Rate limit overridden", target: `Account ${row.accountId}`, newValue: `${row.limit} = ${row.value}`, reason: row.reason });
    return delay(row);
  },

  async removeRateOverride(id: string): Promise<void> {
    const idx = rateOverrides.findIndex((r) => r.id === id);
    if (idx < 0) return fail(404, "NOT_FOUND", "Override not found.");
    const [row] = rateOverrides.splice(idx, 1);
    recordAudit({ action: "Rate limit override ended", target: `Account ${row.accountId}`, oldValue: `${row.limit} = ${row.value}` });
    return delay(undefined);
  },

  async mapKeys(): Promise<MapKey[]> {
    return delay(mapKeys);
  },

  /** ML 11.6: key restrictions are edited here; key values stay on the server and are never shown in full. */
  async updateMapKeyRestrictions(id: string, restrictions: string): Promise<MapKey> {
    const key = mapKeys.find((k) => k.id === id);
    if (!key) return fail(404, "NOT_FOUND", "Key not found.");
    recordAudit({ action: "Map key restrictions changed", target: key.label, oldValue: key.restrictions, newValue: restrictions });
    Object.assign(key, { restrictions, updatedAt: new Date().toISOString(), updatedBy: currentActor().name });
    return delay(key);
  },
};
