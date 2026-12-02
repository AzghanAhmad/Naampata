import { useMocks } from "@/config/env";
import { api } from "@/lib/api-client";
import type { PassiveReport, ReportRowAction } from "@/types/report";
import { delay, fail } from "./mock/delay";
import { buildPassiveReport } from "./mock/reports";
import { lists } from "./mock/settings";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

/** Passive reports the API computes (GET /admin/analytics/passive/:slug). The others have no data source outside demo mode. */
const SERVER_REPORTS = ["typed-language", "same-name", "unsorted-products", "new-product-names"];

/** Passive reports (AP 4.15). Nothing waits on these. */
export const reportsService = {
  async get(slug: string): Promise<PassiveReport> {
    if (!useMocks && SERVER_REPORTS.includes(slug)) return api.get<PassiveReport>(`/admin/analytics/passive/${slug}`);
    const report = buildPassiveReport(slug);
    if (!report) return fail(404, "NOT_FOUND", "Report not found.");
    // No data source for this report outside demo mode: no invented rows, and the screen says so.
    if (!useMocks) return delay({ ...report, tables: report.tables.map((t) => ({ ...t, rows: [] })), rowActions: undefined, unavailable: true });
    return delay(report);
  },

  /** BL 11.8: one tap adds one typed language; Remove takes one name out of the suggestion pool (BL 4.13.8). */
  async rowAction(action: ReportRowAction): Promise<void> {
    if (!useMocks) {
      await api.post("/admin/analytics/passive-actions", { kind: action.kind, value: action.value });
      return;
    }
    {
      if (action.kind === "add_language") {
        const list = lists.find((l) => l.id === "business-languages");
        if (list && !list.entries.some((e) => e.value.toLowerCase() === action.value.toLowerCase())) {
          list.entries.unshift({ id: nextId("business-languages"), value: action.value, addedBy: currentActor().name, addedAt: new Date().toISOString() });
        }
        recordAudit({ action: "List entry added", target: "Business languages", newValue: action.value, note: "From the typed-language report" });
      } else {
        const list = lists.find((l) => l.id === "product-suggestions");
        if (list) list.entries = list.entries.filter((e) => e.value.toLowerCase() !== action.value.toLowerCase());
        recordAudit({ action: "Product suggestion removed", target: "Product suggestion pool", oldValue: action.value, note: "From the new product names report" });
      }
      return delay(undefined);
    }
  },
};
