import { useMocks } from "@/config/env";
import type { PassiveReport, ReportRowAction } from "@/types/report";
import { delay, fail } from "./mock/delay";
import { buildPassiveReport } from "./mock/reports";
import { lists } from "./mock/settings";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

/**
 * Passive reports (AP 4.15). Nothing waits on these.
 * NO BACKEND YET: the API has no passive reports (typed languages, new product names, other-category ...). They keep their mock rows
 * in every mode, so they are samples, not the live platform. (/admin/analytics is a different, real feature.)
 */
export const reportsService = {
  async get(slug: string): Promise<PassiveReport> {
    const report = buildPassiveReport(slug);
    return report ? delay(report) : fail(404, "NOT_FOUND", "Report not found.");
  },

  /** BL 11.8: one tap adds one typed language; Remove takes one name out of the suggestion pool (BL 4.13.8). */
  async rowAction(action: ReportRowAction): Promise<void> {
    // NO BACKEND YET: the lists these rows change are not in the API.
    if (!useMocks) return fail(501, "NOT_AVAILABLE", "This action is not available yet.");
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
