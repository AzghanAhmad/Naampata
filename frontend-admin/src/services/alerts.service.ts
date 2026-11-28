import { api, ApiError, type Page } from "@/lib/api-client";
import type { AdminAlert, AlertRule, AlertSeverity } from "@/types/alert";
import type { CursorPage } from "@/types/common";
import { pageOfCursor, toCursorPage } from "@/lib/paging";

/** Wire shape of GET /alerts (backend/src/alerts). */
interface AlertDto {
  id: string;
  type: string;
  severity: "INFO" | "WARNING" | "DANGER" | "SUCCESS";
  title: string;
  description: string;
  href: string | null;
  status: "OPEN" | "ACKNOWLEDGED";
  acknowledgedAt: string | null;
  createdAt: string;
  acknowledgedBy: { id: string; name: string } | null;
}

interface AlertRuleDto {
  id: string;
  key: string;
  name: string;
  severity: AlertDto["severity"];
  threshold: Record<string, number> | null;
  enabled: boolean;
  updatedAt: string;
}

const SEVERITY: Record<AlertDto["severity"], AlertSeverity> = { INFO: "info", WARNING: "warning", DANGER: "danger", SUCCESS: "success" };
const SEVERITY_BACK: Record<AlertSeverity, AlertDto["severity"]> = { info: "INFO", warning: "WARNING", danger: "DANGER", success: "SUCCESS" };

function toAlert(a: AlertDto): AdminAlert {
  return {
    id: a.id,
    type: a.type,
    severity: SEVERITY[a.severity] ?? "info",
    title: a.title,
    description: a.description,
    createdAt: a.createdAt,
    href: a.href ?? "/alerts",
    kind: "general",
    emailed: false,
    acknowledgedBy: a.acknowledgedBy?.name ?? null,
    acknowledgedAt: a.acknowledgedAt,
  };
}

function toRule(r: AlertRuleDto): AlertRule {
  return { id: r.id, key: r.key, name: r.name, severity: SEVERITY[r.severity] ?? "info", threshold: r.threshold ?? {}, enabled: r.enabled, updatedAt: r.updatedAt };
}

export interface AlertFilters {
  status?: "OPEN" | "ACKNOWLEDGED";
}

/** Alerts (AP 4.10). */
export const alertsService = {
  /** One page, newest first. Paging and the status filter are done by the API. */
  async list(filters: AlertFilters, cursor?: string, limit = 20): Promise<CursorPage<AdminAlert>> {
    const page: Page<AlertDto> = await api.page<AlertDto>("/alerts", { query: { page: pageOfCursor(cursor), limit, status: filters.status, sortBy: "createdAt", sortOrder: "desc" } });
    return toCursorPage(page, toAlert);
  },

  /** Acknowledging is logged by the API and cannot be undone. */
  async acknowledge(id: string): Promise<AdminAlert> {
    return toAlert(await api.patch<AlertDto>(`/alerts/${id}/acknowledge`));
  },

  async rules(): Promise<AlertRule[]> {
    return (await api.get<AlertRuleDto[]>("/alerts/rules")).map(toRule);
  },

  /** Needs settings.manage. A threshold value must be a number of zero or more. */
  async updateRule(id: string, patch: { enabled?: boolean; severity?: AlertSeverity; threshold?: Record<string, number> }): Promise<AlertRule> {
    const body = { enabled: patch.enabled, threshold: patch.threshold, severity: patch.severity ? SEVERITY_BACK[patch.severity] : undefined };
    return toRule(await api.patch<AlertRuleDto>(`/alerts/rules/${id}`, body));
  },

  /**
   * NO BACKEND YET: the daily category/product digest (AP 4.10.1) has no endpoint, so the API never sends a digest
   * alert and this is never reached from a real alert.
   */
  async digestAction(): Promise<AdminAlert> {
    throw new ApiError(501, "NOT_AVAILABLE", "The daily digest is not available yet.");
  },
};
