import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { AdminAlert, DigestAction } from "@/types/alert";
import type { PermissionKey } from "@/types/permission";
import { delay, fail } from "./mock/delay";
import { alerts, digestContent } from "./mock/alerts";
import { lists } from "./mock/settings";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

function listByName(id: string) {
  return lists.find((l) => l.id === id);
}

/** Alerts (AP 4.10). `digestOnly` serves List Managers, who see only the daily digest (AP 4.10.1). */
export const alertsService = {
  async list(digestOnly: boolean, held: PermissionKey[]): Promise<AdminAlert[]> {
    if (useMocks) {
      const rows = alerts
        .filter((a) => !digestOnly || a.kind === "digest" || a.audience === "VIEW_AFFILIATES")
        .filter((a) => !a.audience || held.includes(a.audience))
        // An Affiliate Manager sees only the alerts addressed to them (AF 10), not the whole feed.
        .filter((a) => held.includes("ACK_ALERTS") || held.includes("VIEW_DIGEST") || a.audience === "VIEW_AFFILIATES")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return delay(rows);
    }
    return api.get<AdminAlert[]>("/admin/alerts", { query: { digestOnly } });
  },

  async acknowledge(id: string): Promise<AdminAlert> {
    if (useMocks) {
      const alert = alerts.find((a) => a.id === id);
      if (!alert) return fail(404, "NOT_FOUND", "Alert not found.");
      alert.acknowledgedBy = currentActor().name;
      alert.acknowledgedAt = new Date().toISOString();
      recordAudit({ action: "Alert acknowledged", target: alert.title });
      return delay(alert);
    }
    return api.post<AdminAlert>(`/admin/alerts/${id}/acknowledge`);
  },

  /** AP 4.10.1: one line, one action, one log entry — Remove a suggestion, Rename a system category, Add a photo exception. */
  async digestAction(alertId: string, action: DigestAction): Promise<AdminAlert> {
    if (useMocks) {
      const alert = alerts.find((a) => a.id === alertId);
      if (!alert?.digest) return fail(404, "NOT_FOUND", "Digest not found.");
      const actor = currentActor().name;
      const now = new Date().toISOString();
      if (action.kind === "remove_suggestion") {
        const pool = listByName("product-suggestions");
        if (pool) pool.entries = pool.entries.filter((e) => e.value.toLowerCase() !== action.name.toLowerCase());
        alert.digest.newSuggestions = alert.digest.newSuggestions.filter((n) => n.name !== action.name);
        recordAudit({ action: "Product suggestion removed", target: "Product suggestion pool", oldValue: action.name, note: "From the daily digest" });
      } else if (action.kind === "rename_category") {
        const categories = listByName("business-categories");
        const entry = categories?.entries.find((e) => e.value === action.name);
        if (entry) entry.value = action.newName;
        alert.digest.systemCategories = alert.digest.systemCategories.map((c) => (c.name === action.name ? { ...c, name: action.newName } : c));
        recordAudit({ action: "Category renamed", target: "Business categories", oldValue: action.name, newValue: action.newName, note: "From the daily digest" });
      } else {
        const value = `${action.category} · ${action.label}`;
        const exceptions = listByName("photo-exceptions");
        if (exceptions && !exceptions.entries.some((e) => e.value === value)) exceptions.entries.unshift({ id: nextId("photo-exceptions"), value, addedBy: actor, addedAt: now });
        alert.digest.photoExceptions = alert.digest.photoExceptions.filter((p) => !(p.category === action.category && p.label === action.label));
        recordAudit({ action: "List entry added", target: "Photo exceptions", newValue: value, note: "From the daily digest" });
      }
      Object.assign(digestContent, alert.digest);
      return delay(alert);
    }
    return api.post<AdminAlert>(`/admin/alerts/${alertId}/digest`, action);
  },
};
