import { api, type Page } from "@/lib/api-client";
import type { EditableList, EmergencyState, EmergencySwitch, LegalPage, ListId, PlatformSetting, ReasonList, SettingPreview, SettingVersion, Template } from "@/types/setting";
import { useMocks } from "@/config/env";
import { ACCOUNT_ACTION_LABELS, ACCOUNT_ACTION_REASONS, ACTION_LABELS, ACTION_REASONS, CHAT_OPEN_REASONS, DAYS_REASONS, LISTING_ACTION_LABELS, LISTING_ACTION_REASONS } from "@/constants/reasons";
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
  value: number | string[] | boolean;
  unit: string | null;
  version: number;
  updatedAt: string | null;
  isDefault: boolean;
}

interface SettingDetailDto extends SettingDto {
  versions: { version: number; value: number | string[] | boolean; reason: string | null; createdAt: string; changedBy: { id: string; name: string } | null }[];
}

interface PreviewDto {
  key: string;
  oldValue: number | string[] | boolean;
  newValue: number | string[] | boolean;
  affectedItems: number;
}

/** Lists are shown joined by " · " (the way the support topics were always written) and parsed back by `parseSettingValue`. */
export function formatSettingValue(v: number | string[] | boolean): string {
  if (typeof v === "boolean") return v ? "On" : "Off";
  return Array.isArray(v) ? v.join(" · ") : String(v);
}

/** Text typed in the dialog -> the value the API expects (whole number, or list of text values); null when it is neither. */
export function parseSettingValue(current: number | string[] | boolean | undefined, text: string): number | string[] | boolean | null {
  const t = text.trim();
  if (typeof current === "boolean") return /^(on|true)$/i.test(t) ? true : /^(off|false)$/i.test(t) ? false : null;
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

/** The reason lists every action offers at launch (AP 4.4). A Super Admin edit is stored on the server and replaces the list of the same id. */
const LAUNCH_REASON_LISTS: ReasonList[] = [
  ...Object.entries(ACTION_REASONS).map(([id, reasons]) => ({ id: `action:${id}`, label: ACTION_LABELS[id as keyof typeof ACTION_LABELS], reasons: [...reasons] })),
  ...Object.entries(ACCOUNT_ACTION_REASONS).map(([id, reasons]) => ({ id: `account:${id}`, label: ACCOUNT_ACTION_LABELS[id as keyof typeof ACCOUNT_ACTION_LABELS], reasons: [...reasons] })),
  ...Object.entries(LISTING_ACTION_REASONS).map(([id, reasons]) => ({ id: `listing:${id}`, label: LISTING_ACTION_LABELS[id as keyof typeof LISTING_ACTION_LABELS], reasons: [...reasons] })),
  { id: "days", label: "Add or remove days", reasons: [...DAYS_REASONS] },
  { id: "chat_open", label: "Open a chat", reasons: [...CHAT_OPEN_REASONS] },
];

/** Message templates at launch; the server keeps an edited copy by id. */
const LAUNCH_TEMPLATES: Template[] = [
  { id: "tpl-comeback", name: "Come-back email", subject: "We miss you on NAAMPATA", body: "Hi {name},\n\nThere is new activity near you on NAAMPATA. Come and see what is new in {city}.", updatedAt: "", updatedBy: "" },
  { id: "tpl-removal", name: "Removal notice", subject: "Your {item_type} was removed", body: "Your {item_type} “{title}” was removed because: {reason}. {decided_by}. You can appeal from the app.", updatedAt: "", updatedBy: "" },
  { id: "tpl-days", name: "Days changed", subject: "Days changed on your {item_type}", body: "NAAMPATA team changed the days on “{title}” by {quantity}. Reason: {reason}.", updatedAt: "", updatedBy: "" },
];

/** The legal pages (PRD-02). Nothing is published until a Super Admin publishes version 1. */
const LAUNCH_LEGAL_PAGES: LegalPage[] = [
  ["lg-privacy", "Privacy Policy", "/privacy"],
  ["lg-terms", "Terms of Service (Users)", "/terms"],
  ["lg-business-terms", "Business Terms of Service", "/business-terms"],
  ["lg-refunds", "Subscription Refund Policy", "/refunds"],
  ["lg-content-policy", "Content Moderation Policy", "/content-policy"],
  ["lg-cookies", "Cookie Policy", "/cookies"],
  ["lg-dpa", "Data Processing Agreement", "/dpa"],
  ["lg-affiliate-policy", "Affiliate Commission Policy", "/affiliate-policy"],
  ["lg-copyright", "IP, Copyright and DMCA Policy", "/copyright"],
].map(([id, title, path]) => ({ id, title, path, version: 0, publishedAt: "", lastChange: "small" as const, body: "", reserved: id === "lg-affiliate-policy" || undefined, history: [] }));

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
  async preview(key: string, value: number | string[] | boolean): Promise<SettingPreview> {
    const p = await api.patch<PreviewDto>(`/settings/${encodeURIComponent(key)}`, { value }, { query: { preview: true } });
    return { oldValue: formatSettingValue(p.oldValue), newValue: formatSettingValue(p.newValue), affectedItems: p.affectedItems };
  },

  /** Every save creates version n+1 and applies to new evaluations only (Rulebook 1.4.4, 1.4.5). */
  async update(key: string, value: number | string[] | boolean, reason?: string): Promise<PlatformSetting> {
    return toSetting(await api.patch<SettingDto>(`/settings/${encodeURIComponent(key)}`, { value, reason: reason?.trim() || undefined }));
  },

  /** Restoring creates a new version with the old value; history is never rewound (AP 5.5). */
  async restore(key: string, version: number): Promise<PlatformSetting> {
    return toSetting(await api.post<SettingDto>(`/settings/${encodeURIComponent(key)}/restore/${version}`, {}));
  },

  /* ----------------------------------------------------------------------------------------------
   * Editable lists, reason lists, message templates, legal pages and emergency switches:
   * /admin/catalog/* (backend/src/catalog). In mock mode they keep the sample data in services/mock/settings.ts.
   * -------------------------------------------------------------------------------------------- */

  async lists(): Promise<EditableList[]> {
    if (!useMocks) return api.get<EditableList[]>("/admin/catalog/lists");
    return delay(lists);
  },

  async getList(id: ListId): Promise<EditableList> {
    if (!useMocks) return api.get<EditableList>(`/admin/catalog/lists/${id}`);
    const list = lists.find((l) => l.id === id);
    return list ? delay(list) : fail(404, "NOT_FOUND", "List not found.");
  },

  async addListEntry(id: ListId, value: string, reason: string): Promise<EditableList> {
    if (!useMocks) return api.post<EditableList>(`/admin/catalog/lists/${id}/entries`, { value: value.trim(), reason });
    const list = lists.find((l) => l.id === id);
    if (!list) return fail(404, "NOT_FOUND", "List not found.");
    if (list.entries.some((e) => e.value.toLowerCase() === value.trim().toLowerCase())) return fail(409, "DUPLICATE", "This entry is already on the list.");
    list.entries.unshift({ id: nextId(id), value: value.trim(), addedBy: currentActor().name, addedAt: new Date().toISOString() });
    recordAudit({ action: "List entry added", target: list.name, newValue: value.trim(), reason });
    return delay(list);
  },

  async removeListEntry(id: ListId, entryId: string, reason: string): Promise<EditableList> {
    if (!useMocks) return api.delete<EditableList>(`/admin/catalog/lists/${id}/entries/${entryId}`, { body: { reason } });
    const list = lists.find((l) => l.id === id);
    const entry = list?.entries.find((e) => e.id === entryId);
    if (!list || !entry) return fail(404, "NOT_FOUND", "Entry not found.");
    list.entries = list.entries.filter((e) => e.id !== entryId);
    recordAudit({ action: "List entry removed", target: list.name, oldValue: entry.value, reason });
    return delay(list);
  },

  /** Category lists only: rename keeps the entry, logged (BL 4.3.15). */
  async renameListEntry(id: ListId, entryId: string, value: string, reason: string): Promise<EditableList> {
    if (!useMocks) return api.patch<EditableList>(`/admin/catalog/lists/${id}/entries/${entryId}`, { value: value.trim(), reason });
    const list = lists.find((l) => l.id === id);
    const entry = list?.entries.find((e) => e.id === entryId);
    if (!list || !entry) return fail(404, "NOT_FOUND", "Entry not found.");
    const next = value.trim();
    if (list.entries.some((e) => e.id !== entryId && e.value.toLowerCase() === next.toLowerCase())) return fail(409, "DUPLICATE", "This entry is already on the list.");
    recordAudit({ action: "List entry renamed", target: list.name, oldValue: entry.value, newValue: next, reason });
    entry.value = next;
    return delay(list);
  },

  /** The launch reason lists, replaced by what a Super Admin saved on the server (AP 4.4). */
  async reasonLists(): Promise<ReasonList[]> {
    if (!useMocks) {
      const saved = await api.get<{ id: string; reasons: string[] }[]>("/admin/catalog/reason-lists");
      const byId = new Map(saved.map((s) => [s.id, s.reasons]));
      return LAUNCH_REASON_LISTS.map((l) => ({ ...l, reasons: byId.get(l.id) ?? l.reasons }));
    }
    return delay(reasonLists, 150);
  },

  /** ADMIN_REASON_LISTS (AP 4.4): Super Admin only; a list always keeps at least one reason. */
  async updateReasonList(id: string, reasons: string[]): Promise<ReasonList> {
    if (!useMocks) {
      const saved = await api.put<{ id: string; reasons: string[] }>(`/admin/catalog/reason-lists/${encodeURIComponent(id)}`, { reasons });
      const base = LAUNCH_REASON_LISTS.find((l) => l.id === id);
      return { id, label: base?.label ?? id, reasons: saved.reasons };
    }
    const list = reasonLists.find((l) => l.id === id);
    if (!list) return fail(404, "NOT_FOUND", "Reason list not found.");
    const clean = Array.from(new Set(reasons.map((r) => r.trim()).filter(Boolean)));
    if (clean.length === 0) return fail(422, "EMPTY", "Every action needs at least one reason.");
    recordAudit({ action: "Reason list changed", target: list.label, oldValue: list.reasons.join(" · "), newValue: clean.join(" · ") });
    list.reasons = clean;
    return delay(list);
  },

  async templates(): Promise<Template[]> {
    if (!useMocks) {
      const saved = await api.get<{ id: string; subject: string; body: string; updatedAt: string; updatedBy: string }[]>("/admin/catalog/templates");
      const byId = new Map(saved.map((s) => [s.id, s]));
      return LAUNCH_TEMPLATES.map((t) => ({ ...t, ...(byId.get(t.id) ?? {}) }));
    }
    return delay(templates);
  },

  async updateTemplate(id: string, subject: string, body: string): Promise<Template> {
    if (!useMocks) {
      const saved = await api.put<{ subject: string; body: string; updatedAt: string; updatedBy: string }>(`/admin/catalog/templates/${encodeURIComponent(id)}`, { subject, body });
      const base = LAUNCH_TEMPLATES.find((t) => t.id === id);
      return { id, name: base?.name ?? id, ...saved };
    }
    const t = templates.find((x) => x.id === id);
    if (!t) return fail(404, "NOT_FOUND", "Template not found.");
    recordAudit({ action: "Template edited", target: t.name, oldValue: t.subject, newValue: subject });
    Object.assign(t, { subject, body, updatedAt: new Date().toISOString(), updatedBy: currentActor().name });
    return delay(t);
  },

  async legalPages(): Promise<LegalPage[]> {
    if (!useMocks) {
      const saved = await api.get<{ id: string; version: number; publishedAt: string; lastChange: "material" | "small"; body: string; history: LegalPage["history"] }[]>("/admin/catalog/legal-pages");
      const byId = new Map(saved.map((s) => [s.id, s]));
      return LAUNCH_LEGAL_PAGES.map((p) => ({ ...p, ...(byId.get(p.id) ?? {}) }));
    }
    return delay(legalPages);
  },

  /** PRD-02 5.5: one action that marks the new version "material" or "small". */
  async publishLegal(id: string, change: "material" | "small", body: string, reason: string): Promise<LegalPage> {
    if (!useMocks) {
      const saved = await api.post<{ version: number; publishedAt: string; lastChange: "material" | "small"; body: string; history: LegalPage["history"] }>(`/admin/catalog/legal-pages/${encodeURIComponent(id)}/publish`, { change, body, reason });
      const base = LAUNCH_LEGAL_PAGES.find((p) => p.id === id);
      return { ...(base as LegalPage), ...saved, id };
    }
    const p = legalPages.find((x) => x.id === id);
    if (!p) return fail(404, "NOT_FOUND", "Page not found.");
    if (p.reserved) return fail(400, "RESERVED", "This page stays reserved and unpublished.");
    if (!body.trim()) return fail(400, "EMPTY", "The page text cannot be empty.");
    p.version += 1;
    p.publishedAt = new Date().toISOString();
    p.lastChange = change;
    p.body = body;
    p.history.unshift({ version: p.version, publishedAt: p.publishedAt, change, by: currentActor().name });
    recordAudit({ action: "Legal page published", target: p.title, newValue: `Version ${p.version} (${change})`, reason });
    return delay(p);
  },

  async emergency(): Promise<EmergencyState> {
    if (!useMocks) return api.get<EmergencyState>("/admin/catalog/emergency");
    return delay(emergency, 150);
  },

  /** AP 11.4 emergency switches. Marketing email is paused through its own endpoints; chat and new admin logins through the catalogue ones. */
  async setEmergency(which: EmergencySwitch, on: boolean, reason: string): Promise<EmergencyState> {
    if (!useMocks) {
      if (which === "marketing") await api.post(on ? "/marketing/pause" : "/marketing/restart", { reason });
      else await api.put(`/admin/catalog/emergency/${which}`, { paused: on, reason });
      return api.get<EmergencyState>("/admin/catalog/emergency");
    }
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
    recordAudit({ action: `${names[which]} ${on ? "paused" : "restarted"}`, target: "Emergency switch", oldValue: on ? "On" : "Paused", newValue: on ? "Paused" : "On", reason });
    return delay(emergency);
  },
};
