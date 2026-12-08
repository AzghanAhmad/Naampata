import { api, type Page } from "@/lib/api-client";
import { pageOfCursor, toCursorPage } from "@/lib/paging";
import type { AuditFilters, AuditRow } from "@/types/audit";
import type { CursorPage } from "@/types/common";
import { adminService } from "./admin.service";
import { roleDisplayName } from "./auth.service";

/** Wire shape of GET /audit-logs (backend/src/audit/audit.service.ts). */
interface AuditDto {
  id: string;
  actorId: string | null;
  actorType: "USER" | "ADMIN" | "SYSTEM";
  roleUsed: string | null;
  /** The admin name, resolved by the API. */
  actorName?: string | null;
  action: string;
  resourceType: string;
  /** Offer, Event, Auction, Opportunity, Business listing... resolved by the API; older rows stored an item as "Listing". */
  resourceLabel?: string;
  resourceId: string | null;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  note: string | null;
  createdAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAMES_TTL_MS = 5 * 60_000;
const EXPORT_PAGE = 100;
const EXPORT_MAX_PAGES = 10;

let names: { at: number; byId: Map<string, string> } | null = null;

/** The audit log stores an actor ID only. Admin names come from the admin people list when the viewer may read it. */
async function adminNames(): Promise<Map<string, string>> {
  if (names && Date.now() - names.at < NAMES_TTL_MS) return names.byId;
  const byId = new Map<string, string>();
  try {
    for (const p of await adminService.list()) byId.set(p.id, p.name);
  } catch {
    /* no permission to list admins (admin.manage): rows fall back to a short ID */
  }
  names = { at: Date.now(), byId };
  return byId;
}

/** Readable names for the actions an admin looks for; anything else becomes words ("USER_SUSPENDED" -> "User suspended"). */
export const ACTION_LABELS: Record<string, string> = {
  ACCOUNT_OPENED: "Account opened (investigation access)",
  LISTING_OPENED: "Business listing opened (investigation access)",
  ITEM_OPENED: "Item opened (investigation access)",
  CHAT_OPENED: "Chat opened (investigation access)",
  ACCOUNT_NOTE_ADDED: "Admin note added",
  LISTING_APPROVED: "Item approved",
  LISTING_DECLINED: "Item declined",
  LISTING_REMOVED: "Item removed",
  LISTING_RESTORED: "Item restored",
  BUSINESS_PLAN_RESET: "Plan reset to Free (maintenance)",
};

export function actionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const t = action.toLowerCase().replace(/_/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function actorLabel(r: AuditDto, byId: Map<string, string>): string {
  if (r.actorType === "SYSTEM" || !r.actorId) return "System";
  if (r.actorName) return r.actorName;
  const known = r.actorType === "ADMIN" ? byId.get(r.actorId) : undefined;
  return known ?? `${r.actorType === "ADMIN" ? "Admin" : "User"} ${r.actorId.slice(0, 8)}`;
}

function show(v: unknown): string | undefined {
  if (v === null || v === undefined) return undefined;
  return typeof v === "string" ? v : JSON.stringify(v);
}

function toRow(r: AuditDto, byId: Map<string, string>): AuditRow {
  return {
    id: r.id,
    at: r.createdAt,
    adminId: r.actorId ?? "",
    adminName: actorLabel(r, byId),
    roleUsed: r.roleUsed ? roleDisplayName(r.roleUsed) : "—",
    action: r.action,
    actionLabel: actionLabel(r.action),
    target: r.resourceId ? `${r.resourceLabel ?? r.resourceType} ${r.resourceId}` : (r.resourceLabel ?? r.resourceType),
    oldValue: show(r.oldValue),
    newValue: show(r.newValue),
    reason: r.reason ?? undefined,
    note: r.note ?? undefined,
  };
}

function query(filters: AuditFilters) {
  return {
    actorType: filters.actorType,
    // The API takes an exact actor ID; anything that is not an ID is not sent instead of causing a 400 on every keystroke.
    actorId: filters.actorId && UUID.test(filters.actorId.trim()) ? filters.actorId.trim() : undefined,
    action: filters.action?.trim() || undefined,
    resourceType: filters.resourceType?.trim() || undefined,
    from: filters.from ? `${filters.from}T00:00:00.000Z` : undefined,
    to: filters.to ? `${filters.to}T23:59:59.999Z` : undefined,
    sortBy: "createdAt",
    sortOrder: "desc" as const,
  };
}

/** Audit Log (AP 4.13). Read-only: no row can be edited or deleted. */
export const auditService = {
  async list(filters: AuditFilters, cursor?: string): Promise<CursorPage<AuditRow>> {
    const [page, byId] = await Promise.all([api.page<AuditDto>("/audit-logs", { query: { ...query(filters), page: pageOfCursor(cursor), limit: 20 } }), adminNames()]);
    return toCursorPage(page, (r) => toRow(r, byId));
  },

  /**
   * CSV export. The API has no export call, so the rows matching the filters are fetched page by page (newest first, at
   * most EXPORT_MAX_PAGES x EXPORT_PAGE rows) and the file is built in the browser. The export itself is not logged and
   * has no hourly limit yet (NO BACKEND YET).
   */
  async exportRows(filters: AuditFilters): Promise<{ rows: AuditRow[]; truncated: boolean }> {
    const byId = await adminNames();
    const rows: AuditRow[] = [];
    let truncated = false;
    for (let page = 1; page <= EXPORT_MAX_PAGES; page += 1) {
      const res: Page<AuditDto> = await api.page<AuditDto>("/audit-logs", { query: { ...query(filters), page, limit: EXPORT_PAGE } });
      rows.push(...res.items.map((r) => toRow(r, byId)));
      if (page >= res.meta.totalPages) break;
      if (page === EXPORT_MAX_PAGES) truncated = true;
    }
    return { rows, truncated };
  },
};
