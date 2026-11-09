import type { AuditRow } from "@/types/audit";
import { currentActor, hoursAgo, nextId } from "./helpers";

export const auditRows: AuditRow[] = [
  { id: "au-1", at: hoursAgo(1), adminId: "adm-2", adminName: "Michael Brooks", roleUsed: "Content Moderator", action: "Remove", target: "Offer of-2003", oldValue: "Visible", newValue: "Removed", reason: "Scam" },
  { id: "au-2", at: hoursAgo(2), adminId: "adm-1", adminName: "Emily Carter", roleUsed: "Super Admin", action: "Setting changed", target: "SUSPENSION_DAYS", oldValue: "30", newValue: "30", reason: "Restored version 2" },
  { id: "au-3", at: hoursAgo(3), adminId: "adm-6", adminName: "Chris Walker", roleUsed: "Support Agent", action: "Ticket account opened", target: "Account acc-1003" },
  { id: "au-4", at: hoursAgo(5), adminId: "adm-2", adminName: "Michael Brooks", roleUsed: "Content Moderator", action: "Investigation access", target: "Listing ls-1002" },
  { id: "au-5", at: hoursAgo(8), adminId: "adm-4", adminName: "David Miller", roleUsed: "List Manager", action: "List entry added", target: "Banned words", newValue: "replica" },
  { id: "au-6", at: hoursAgo(12), adminId: "adm-1", adminName: "Emily Carter", roleUsed: "Super Admin", action: "Admin login", target: "Admin adm-1" },
  { id: "au-7", at: hoursAgo(20), adminId: "adm-2", adminName: "Michael Brooks", roleUsed: "Content Moderator", action: "Clear", target: "Review rv-0991", oldValue: "Open", newValue: "Cleared", reason: "Report was false", note: "Reporter is a competitor on the same street." },
  { id: "au-8", at: hoursAgo(30), adminId: "adm-1", adminName: "Emily Carter", roleUsed: "Super Admin", action: "Days added", target: "Event it-3001", oldValue: "4", newValue: "7", reason: "Store purchase not applied" },
  { id: "au-9", at: hoursAgo(50), adminId: "adm-5", adminName: "Jessica Taylor", roleUsed: "CSAM Reviewer", action: "CSAM flag opened", target: "Flag cs-0100" },
  { id: "au-10", at: hoursAgo(72), adminId: "adm-1", adminName: "Emily Carter", roleUsed: "Super Admin", action: "Admin added", target: "Admin adm-7", newValue: "Content Moderator" },
];

/** Every mock change writes one row; rows are never edited or deleted (AP 4.13, Rulebook 1.4.3). */
export function recordAudit(entry: Omit<AuditRow, "id" | "at" | "adminId" | "adminName" | "roleUsed">): void {
  const actor = currentActor();
  auditRows.unshift({
    id: nextId("au"),
    at: new Date().toISOString(),
    adminId: actor.id,
    adminName: actor.name,
    roleUsed: actor.roleUsed,
    ...entry,
  });
}

/** Once-per-hour limits for audit export and report downloads (AP 6.3, AP 12.11.4), per admin. */
const lastExport = new Map<string, number>();

export function checkHourlyLimit(kind: "audit" | "report", adminId: string): { ok: true } | { ok: false; nextAllowedAt: string } {
  const key = `${kind}:${adminId}`;
  const last = lastExport.get(key);
  const hour = 3_600_000;
  if (last && Date.now() - last < hour) return { ok: false, nextAllowedAt: new Date(last + hour).toISOString() };
  lastExport.set(key, Date.now());
  return { ok: true };
}
