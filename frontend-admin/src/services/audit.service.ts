import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { AuditFilters, AuditRow } from "@/types/audit";
import type { CursorPage } from "@/types/common";
import { delay, fail, paginate } from "./mock/delay";
import { auditRows, checkHourlyLimit, recordAudit } from "./mock/audit";
import { currentActor, matches } from "./mock/helpers";
import { formatDateTime } from "@/lib/format";

function filtered(filters: AuditFilters): AuditRow[] {
  return auditRows.filter(
    (r) =>
      matches([r.adminName], filters.admin) &&
      matches([r.action], filters.action) &&
      matches([r.target], filters.target) &&
      (!filters.from || r.at >= filters.from) &&
      (!filters.to || r.at <= `${filters.to}T23:59:59.999Z`),
  );
}

/** Audit Log (AP 4.13). Read-only: no row can be edited or deleted. */
export const auditService = {
  async list(filters: AuditFilters, cursor?: string): Promise<CursorPage<AuditRow>> {
    if (useMocks) return delay(paginate(filtered(filters), cursor, 15));
    return api.get<CursorPage<AuditRow>>("/admin/audit", { query: { ...filters, cursor } });
  },

  /** Once per hour per admin; refused with the time the next export is allowed (AP 13). */
  async exportCsv(filters: AuditFilters): Promise<AuditRow[]> {
    if (useMocks) {
      const limit = checkHourlyLimit("audit", currentActor().id);
      if (!limit.ok) return fail(429, "HOURLY_LIMIT", `You can export once per hour. Next export allowed at ${formatDateTime(limit.nextAllowedAt)}.`);
      const rows = filtered(filters);
      recordAudit({ action: "Audit log exported", target: "Audit log", newValue: JSON.stringify(filters) });
      return delay(rows);
    }
    return api.post<AuditRow[]>("/admin/audit/export", filters);
  },
};
