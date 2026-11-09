import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { CacheClear, IndexStatus, MapKey, RateLimitOverride, SearchHealth } from "@/types/system";
import { delay, fail } from "./mock/delay";
import { cacheClears, indexStatus, mapKeys, rateOverrides, searchHealth } from "./mock/system";
import { findAccount } from "./mock/catalog";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

/** Super Admin system controls (AP 11.2, AP 6.2): search rebuild, cache, rate-limit overrides, map keys. */
export const systemService = {
  async indexStatus(): Promise<IndexStatus> {
    if (useMocks) return delay(indexStatus);
    return api.get<IndexStatus>("/admin/system/search-index");
  },

  /** S 11.4: start a full rebuild. The panel never ranks anything (S 11.3.1). */
  async rebuildIndex(): Promise<IndexStatus> {
    if (useMocks) {
      if (indexStatus.state === "Rebuilding") return fail(409, "IN_PROGRESS", "A rebuild is already running.");
      indexStatus.state = "Rebuilding";
      indexStatus.lastRebuildAt = new Date().toISOString();
      indexStatus.lastRebuildBy = currentActor().name;
      recordAudit({ action: "Search index rebuild started", target: "Search index" });
      // The mock finishes the rebuild a few seconds later so the screen shows both states.
      setTimeout(() => {
        indexStatus.state = "Idle";
        indexStatus.mismatches = 0;
      }, 5_000);
      return delay(indexStatus);
    }
    return api.post<IndexStatus>("/admin/system/search-index/rebuild");
  },

  async cacheClears(): Promise<CacheClear[]> {
    if (useMocks) return delay(cacheClears);
    return api.get<CacheClear[]>("/admin/system/search-cache");
  },

  /** S 11.1.1: one city or one category per clear, logged. */
  async clearCache(scope: "city" | "category", value: string): Promise<CacheClear> {
    if (useMocks) {
      const row: CacheClear = { id: nextId("cc"), scope, value, at: new Date().toISOString(), by: currentActor().name };
      cacheClears.unshift(row);
      recordAudit({ action: "Search cache cleared", target: `${scope === "city" ? "City" : "Category"} ${value}` });
      return delay(row);
    }
    return api.post<CacheClear>("/admin/system/search-cache/clear", { scope, value });
  },

  /** S 11.2: read-only health screens. */
  async searchHealth(): Promise<SearchHealth> {
    if (useMocks) return delay(searchHealth);
    return api.get<SearchHealth>("/admin/system/search-health");
  },

  async rateOverrides(): Promise<RateLimitOverride[]> {
    if (useMocks) return delay(rateOverrides);
    return api.get<RateLimitOverride[]>("/admin/system/rate-overrides");
  },

  /** S 11.1.1: one account at a time, with a reason, logged. */
  async addRateOverride(input: { accountId: string; limit: string; value: string; reason: string }): Promise<RateLimitOverride> {
    if (useMocks) {
      if (!findAccount(input.accountId.trim())) return fail(404, "NO_ACCOUNT", "No account has this ID.");
      const row: RateLimitOverride = { id: nextId("ro"), ...input, accountId: input.accountId.trim(), at: new Date().toISOString(), by: currentActor().name };
      rateOverrides.unshift(row);
      recordAudit({ action: "Rate limit overridden", target: `Account ${row.accountId}`, newValue: `${row.limit} = ${row.value}`, reason: row.reason });
      return delay(row);
    }
    return api.post<RateLimitOverride>("/admin/system/rate-overrides", input);
  },

  async removeRateOverride(id: string): Promise<void> {
    if (useMocks) {
      const idx = rateOverrides.findIndex((r) => r.id === id);
      if (idx < 0) return fail(404, "NOT_FOUND", "Override not found.");
      const [row] = rateOverrides.splice(idx, 1);
      recordAudit({ action: "Rate limit override ended", target: `Account ${row.accountId}`, oldValue: `${row.limit} = ${row.value}` });
      return delay(undefined);
    }
    return api.delete<void>(`/admin/system/rate-overrides/${id}`);
  },

  async mapKeys(): Promise<MapKey[]> {
    if (useMocks) return delay(mapKeys);
    return api.get<MapKey[]>("/admin/system/map-keys");
  },

  /** ML 11.6: key restrictions are edited here; key values stay on the server and are never shown in full. */
  async updateMapKeyRestrictions(id: string, restrictions: string): Promise<MapKey> {
    if (useMocks) {
      const key = mapKeys.find((k) => k.id === id);
      if (!key) return fail(404, "NOT_FOUND", "Key not found.");
      recordAudit({ action: "Map key restrictions changed", target: key.label, oldValue: key.restrictions, newValue: restrictions });
      Object.assign(key, { restrictions, updatedAt: new Date().toISOString(), updatedBy: currentActor().name });
      return delay(key);
    }
    return api.put<MapKey>(`/admin/system/map-keys/${id}`, { restrictions });
  },
};
