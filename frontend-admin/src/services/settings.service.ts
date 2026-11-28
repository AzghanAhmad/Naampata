import { api, type Page } from "@/lib/api-client";
import type { EditableList, EmergencyState, EmergencySwitch, LegalPage, ListId, PlatformSetting, ReasonList, SettingPreview, SettingVersion, Template } from "@/types/setting";
import { delay, fail } from "./mock/delay";
import { emergency, legalPages, lists, reasonLists, templates } from "./mock/settings";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";

/* ------------------------------------------------------------------------------------------------
 * Platform settings: GET/PATCH /settings (backend/src/settings). A value is a whole number or a list of text values,
 * validated and range-checked by the API; every save is a new numbered version.
 * ---------------------------------------------------------------------------------------------- */

interface SettingDto {
  name: string;
  group: string;
  description: string;
  value: number | string[];
  unit: string | null;
  version: number;
  updatedAt: string | null;
  isDefault: boolean;
}

interface SettingDetailDto extends SettingDto {
  versions: { version: number; value: number | string[]; reason: string | null; createdAt: string; changedBy: { id: string; name: string } | null }[];
}

interface PreviewDto {
  key: string;
  oldValue: number | string[];
  newValue: number | string[];
  affectedItems: number;
}

/** Lists are shown joined by " · " (the way the support topics were always written) and parsed back by `parseSettingValue`. */
export function formatSettingValue(v: number | string[]): string {
  return Array.isArray(v) ? v.join(" · ") : String(v);
}

/** Text typed in the dialog -> the value the API expects (whole number, or list of text values); null when it is neither. */
export function parseSettingValue(current: number | string[] | undefined, text: string): number | string[] | null {
  const t = text.trim();
  if (Array.isArray(current)) {
    const items = t.split(/[·\n,]/).map((x) => x.trim()).filter(Boolean);
    return items.length > 0 ? items : null;
  }
  return /^-?\d+$/.test(t) ? Number(t) : null;
}

function toSetting(s: SettingDto): PlatformSetting {
  return {
    key: s.name,
    description: s.description,
    value: formatSettingValue(s.value),
    unit: s.unit ?? "",
    group: s.group,
    source: "",
    whoMayChange: "Holders of settings.manage",
    lastChangedBy: "",
    lastChangedAt: s.updatedAt ?? "",
    version: s.version,
    affectedLiveItems: 0,
    raw: s.value,
    isDefault: s.isDefault,
  };
}

function toVersion(v: SettingDetailDto["versions"][number]): SettingVersion {
  return { version: v.version, value: formatSettingValue(v.value), changedBy: v.changedBy?.name ?? "Launch value", changedAt: v.createdAt, reason: v.reason ?? undefined };
}

export interface SettingsFilters {
  search?: string;
  group?: string;
}

export const settingsService = {
  /** Settings matching the filters. The API filters and sorts by name; it has ~30, so one page of 100 holds them all. */
  async list(filters: SettingsFilters = {}): Promise<PlatformSetting[]> {
    const rows: PlatformSetting[] = [];
    for (let page = 1; page <= 10; page += 1) {
      const res: Page<SettingDto> = await api.page<SettingDto>("/settings", { query: { page, limit: 100, search: filters.search?.trim() || undefined, group: filters.group || undefined, sortBy: "name", sortOrder: "asc" } });
      rows.push(...res.items.map(toSetting));
      if (page >= res.meta.totalPages) break;
    }
    return rows;
  },

  /** One setting with its version history. */
  async get(key: string): Promise<PlatformSetting> {
    const s = await api.get<SettingDetailDto>(`/settings/${encodeURIComponent(key)}`);
    return { ...toSetting(s), lastChangedBy: s.versions[0]?.changedBy?.name ?? "", versions: s.versions.map(toVersion) };
  },

  /** Asks the API what a change would do, without saving. It also validates the type and range. */
  async preview(key: string, value: number | string[]): Promise<SettingPreview> {
    const p = await api.patch<PreviewDto>(`/settings/${encodeURIComponent(key)}`, { value }, { query: { preview: true } });
    return { oldValue: formatSettingValue(p.oldValue), newValue: formatSettingValue(p.newValue), affectedItems: p.affectedItems };
  },

  /** Every save creates version n+1 and applies to new evaluations only (Rulebook 1.4.4, 1.4.5). */
  async update(key: string, value: number | string[], reason?: string): Promise<PlatformSetting> {
    return toSetting(await api.patch<SettingDto>(`/settings/${encodeURIComponent(key)}`, { value, reason: reason?.trim() || undefined }));
  },

  /** Restoring creates a new version with the old value; history is never rewound (AP 5.5). */
  async restore(key: string, version: number): Promise<PlatformSetting> {
    return toSetting(await api.post<SettingDto>(`/settings/${encodeURIComponent(key)}/restore/${version}`, {}));
  },

  /* ----------------------------------------------------------------------------------------------
   * NO BACKEND YET: everything below has no endpoint (editable word lists, ADMIN_REASON_LISTS, notification and email
   * templates, legal pages, emergency switches). It keeps the sample data in services/mock/settings.ts and works the
   * same whatever NEXT_PUBLIC_DATA_SOURCE says: nothing here calls the API.
   * -------------------------------------------------------------------------------------------- */

  async lists(): Promise<EditableList[]> {
    return delay(lists);
  },

  async getList(id: ListId): Promise<EditableList> {
    const list = lists.find((l) => l.id === id);
    return list ? delay(list) : fail(404, "NOT_FOUND", "List not found.");
  },

  async addListEntry(id: ListId, value: string): Promise<EditableList> {
    const list = lists.find((l) => l.id === id);
    if (!list) return fail(404, "NOT_FOUND", "List not found.");
    if (list.entries.some((e) => e.value.toLowerCase() === value.trim().toLowerCase())) return fail(409, "DUPLICATE", "This entry is already on the list.");
    list.entries.unshift({ id: nextId(id), value: value.trim(), addedBy: currentActor().name, addedAt: new Date().toISOString() });
    recordAudit({ action: "List entry added", target: list.name, newValue: value.trim() });
    return delay(list);
  },

  async removeListEntry(id: ListId, entryId: string): Promise<EditableList> {
    const list = lists.find((l) => l.id === id);
    const entry = list?.entries.find((e) => e.id === entryId);
    if (!list || !entry) return fail(404, "NOT_FOUND", "Entry not found.");
    list.entries = list.entries.filter((e) => e.id !== entryId);
    recordAudit({ action: "List entry removed", target: list.name, oldValue: entry.value });
    return delay(list);
  },

  /** Category lists only: rename keeps the entry, logged (BL 4.3.15). */
  async renameListEntry(id: ListId, entryId: string, value: string): Promise<EditableList> {
    const list = lists.find((l) => l.id === id);
    const entry = list?.entries.find((e) => e.id === entryId);
    if (!list || !entry) return fail(404, "NOT_FOUND", "Entry not found.");
    const next = value.trim();
    if (list.entries.some((e) => e.id !== entryId && e.value.toLowerCase() === next.toLowerCase())) return fail(409, "DUPLICATE", "This entry is already on the list.");
    recordAudit({ action: "List entry renamed", target: list.name, oldValue: entry.value, newValue: next });
    entry.value = next;
    return delay(list);
  },

  async reasonLists(): Promise<ReasonList[]> {
    return delay(reasonLists, 150);
  },

  /** ADMIN_REASON_LISTS (AP 4.4): Super Admin only; a list always keeps at least one reason. */
  async updateReasonList(id: string, reasons: string[]): Promise<ReasonList> {
    const list = reasonLists.find((l) => l.id === id);
    if (!list) return fail(404, "NOT_FOUND", "Reason list not found.");
    const clean = Array.from(new Set(reasons.map((r) => r.trim()).filter(Boolean)));
    if (clean.length === 0) return fail(422, "EMPTY", "Every action needs at least one reason.");
    recordAudit({ action: "Reason list changed", target: list.label, oldValue: list.reasons.join(" · "), newValue: clean.join(" · ") });
    list.reasons = clean;
    return delay(list);
  },

  async templates(): Promise<Template[]> {
    return delay(templates);
  },

  async updateTemplate(id: string, subject: string, body: string): Promise<Template> {
    const t = templates.find((x) => x.id === id);
    if (!t) return fail(404, "NOT_FOUND", "Template not found.");
    recordAudit({ action: "Template edited", target: t.name, oldValue: t.subject, newValue: subject });
    Object.assign(t, { subject, body, updatedAt: new Date().toISOString(), updatedBy: currentActor().name });
    return delay(t);
  },

  async legalPages(): Promise<LegalPage[]> {
    return delay(legalPages);
  },

  /** PRD-02 5.5: one action that marks the new version "material" or "small". */
  async publishLegal(id: string, change: "material" | "small", body: string): Promise<LegalPage> {
    const p = legalPages.find((x) => x.id === id);
    if (!p) return fail(404, "NOT_FOUND", "Page not found.");
    if (p.reserved) return fail(400, "RESERVED", "This page stays reserved and unpublished.");
    if (!body.trim()) return fail(400, "EMPTY", "The page text cannot be empty.");
    p.version += 1;
    p.publishedAt = new Date().toISOString();
    p.lastChange = change;
    p.body = body;
    p.history.unshift({ version: p.version, publishedAt: p.publishedAt, change, by: currentActor().name });
    recordAudit({ action: "Legal page published", target: p.title, newValue: `Version ${p.version} (${change})` });
    return delay(p);
  },

  async emergency(): Promise<EmergencyState> {
    return delay(emergency, 150);
  },

  /** AP 11.4 emergency switches (sample data only: no chat, admin-login or marketing pause exists in the API). */
  async setEmergency(which: EmergencySwitch, on: boolean): Promise<EmergencyState> {
    const actor = currentActor();
    if (which === "chat") emergency.chatPaused = on;
    if (which === "admin_logins") emergency.adminLoginsPaused = on;
    if (which === "marketing") {
      emergency.marketingPaused = on;
      if (!on) emergency.marketingPausedByBrake = false;
    }
    emergency.changedAt = new Date().toISOString();
    emergency.changedBy = actor.name;
    const names = { chat: "Chat sending", admin_logins: "New admin logins", marketing: "Marketing email" };
    recordAudit({ action: `${names[which]} ${on ? "paused" : "restarted"}`, target: "Emergency switch", oldValue: on ? "On" : "Paused", newValue: on ? "Paused" : "On" });
    return delay(emergency);
  },
};
