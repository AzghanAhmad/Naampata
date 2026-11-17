import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import type { EditableList, EmergencyState, EmergencySwitch, LegalPage, ListId, PlatformSetting, ReasonList, Template } from "@/types/setting";
import { delay, fail } from "./mock/delay";
import { emergency, legalPages, lists, reasonLists, settings, templates } from "./mock/settings";
import { marketingStatus, newsEmails } from "./mock/marketing";
import { pushAlert } from "./mock/alerts";
import { recordAudit } from "./mock/audit";
import { currentActor, nextId } from "./mock/helpers";
import { affiliatesService } from "./affiliates.service";

function numberOf(key: string, override?: { key: string; value: string }): number {
  if (override?.key === key) return Number(override.value);
  return Number(settings.find((x) => x.key === key)?.value);
}

/**
 * Cross-setting rules the screen enforces before saving. Rulebook 7.8.1: ACTIVE_PURGE_DAYS +
 * BACKUP_RETENTION_DAYS + 7 must never exceed BACKUP_PURGE_DAYS. RQ 6.1: REQUEST_LIFE_DAYS never above 30.
 */
function invariantError(key: string, value: string): string | null {
  const change = { key, value };
  if (["ACTIVE_PURGE_DAYS", "BACKUP_RETENTION_DAYS", "BACKUP_PURGE_DAYS"].includes(key)) {
    const total = numberOf("ACTIVE_PURGE_DAYS", change) + numberOf("BACKUP_RETENTION_DAYS", change) + 7;
    if (total > numberOf("BACKUP_PURGE_DAYS", change)) return `ACTIVE_PURGE_DAYS + BACKUP_RETENTION_DAYS + 7 (${total}) must not be more than BACKUP_PURGE_DAYS. Change refused.`;
  }
  if (key === "REQUEST_LIFE_DAYS" && Number(value) > 30) return "REQUEST_LIFE_DAYS can never be above 30 (RQ 6.1).";
  if (key === "AFFILIATE_ENABLED" && value !== "On" && value !== "Off") return "AFFILIATE_ENABLED must be On or Off.";
  if (key === "AFFILIATE_TAX_PERCENT" && !(Number(value) >= 0 && Number(value) < 100)) return "AFFILIATE_TAX_PERCENT must be a number from 0 up to 100.";
  if (key === "SUPPORT_TOPICS" && value.split("·").filter((t) => t.trim()).length === 0) return "SUPPORT_TOPICS needs at least one topic.";
  return null;
}

function newVersion(s: PlatformSetting, value: string) {
  const actor = currentActor();
  s.version += 1;
  s.value = value;
  s.lastChangedBy = actor.name;
  s.lastChangedAt = new Date().toISOString();
  s.versions.push({ version: s.version, value, changedBy: actor.name, changedAt: s.lastChangedAt });
}

/** AP 10.1: a money setting change alerts and emails every Super Admin. */
function moneyAlert(key: string, oldValue: string, newValue: string) {
  pushAlert({ type: "money_setting_changed", severity: "warning", title: "Money setting changed", description: `${key} changed from ${oldValue} to ${newValue} by ${currentActor().name}. Every Super Admin was emailed.`, href: "/settings", kind: "general", emailed: true });
}

export const settingsService = {
  async list(): Promise<PlatformSetting[]> {
    if (useMocks) return delay(settings);
    return api.get<PlatformSetting[]>("/admin/settings");
  },

  /** Every save creates version n+1 and applies to new evaluations only (Rulebook 1.4.4, 1.4.5). */
  async update(key: string, value: string, confirmedLarge: boolean): Promise<PlatformSetting> {
    if (useMocks) {
      const s = settings.find((x) => x.key === key);
      if (!s) return fail(404, "NOT_FOUND", "Setting not found.");
      if (s.group === "fixed") return fail(403, "FIXED", "This value is fixed. Changing it needs a release (Rulebook 7.8.4).");
      const invalid = invariantError(key, value);
      if (invalid) return fail(422, "INVARIANT", invalid);
      if (s.affectedLiveItems > 100 && !confirmedLarge) return fail(428, "SECOND_CONFIRMATION", "This change affects more than 100 live items and needs a second confirmation.");
      const old = s.value;
      newVersion(s, value);
      recordAudit({ action: "Setting changed", target: key, oldValue: old, newValue: value });
      if (s.money) moneyAlert(key, old, value);
      if (key === "AFFILIATE_ENABLED") affiliatesService.onProgrammeSwitched(value);
      return delay(s);
    }
    return api.put<PlatformSetting>(`/admin/settings/${key}`, { value, confirmedLarge });
  },

  /** Restoring creates a new version with the old value; history is never rewound (AP 5.5). */
  async restore(key: string, version: number): Promise<PlatformSetting> {
    if (useMocks) {
      const s = settings.find((x) => x.key === key);
      const target = s?.versions.find((v) => v.version === version);
      if (!s || !target) return fail(404, "NOT_FOUND", "Version not found.");
      const invalid = invariantError(key, target.value);
      if (invalid) return fail(422, "INVARIANT", invalid);
      const old = s.value;
      newVersion(s, target.value);
      if (s.money) moneyAlert(key, old, target.value);
      recordAudit({ action: "Setting restored", target: key, oldValue: old, newValue: target.value, note: `Restored version ${version}` });
      return delay(s);
    }
    return api.post<PlatformSetting>(`/admin/settings/${key}/restore`, { version });
  },

  async lists(): Promise<EditableList[]> {
    if (useMocks) return delay(lists);
    return api.get<EditableList[]>("/admin/lists");
  },

  async getList(id: ListId): Promise<EditableList> {
    if (useMocks) {
      const list = lists.find((l) => l.id === id);
      return list ? delay(list) : fail(404, "NOT_FOUND", "List not found.");
    }
    return api.get<EditableList>(`/admin/lists/${id}`);
  },

  async addListEntry(id: ListId, value: string): Promise<EditableList> {
    if (useMocks) {
      const list = lists.find((l) => l.id === id);
      if (!list) return fail(404, "NOT_FOUND", "List not found.");
      if (list.entries.some((e) => e.value.toLowerCase() === value.trim().toLowerCase())) return fail(409, "DUPLICATE", "This entry is already on the list.");
      list.entries.unshift({ id: nextId(id), value: value.trim(), addedBy: currentActor().name, addedAt: new Date().toISOString() });
      recordAudit({ action: "List entry added", target: list.name, newValue: value.trim() });
      return delay(list);
    }
    return api.post<EditableList>(`/admin/lists/${id}/entries`, { value });
  },

  async removeListEntry(id: ListId, entryId: string): Promise<EditableList> {
    if (useMocks) {
      const list = lists.find((l) => l.id === id);
      const entry = list?.entries.find((e) => e.id === entryId);
      if (!list || !entry) return fail(404, "NOT_FOUND", "Entry not found.");
      list.entries = list.entries.filter((e) => e.id !== entryId);
      recordAudit({ action: "List entry removed", target: list.name, oldValue: entry.value });
      return delay(list);
    }
    return api.delete<EditableList>(`/admin/lists/${id}/entries/${entryId}`);
  },

  /** Category lists only (MANAGE_CATEGORIES): rename keeps the entry, logged (BL 4.3.15). */
  async renameListEntry(id: ListId, entryId: string, value: string): Promise<EditableList> {
    if (useMocks) {
      const list = lists.find((l) => l.id === id);
      const entry = list?.entries.find((e) => e.id === entryId);
      if (!list || !entry) return fail(404, "NOT_FOUND", "Entry not found.");
      const next = value.trim();
      if (list.entries.some((e) => e.id !== entryId && e.value.toLowerCase() === next.toLowerCase())) return fail(409, "DUPLICATE", "This entry is already on the list.");
      recordAudit({ action: "List entry renamed", target: list.name, oldValue: entry.value, newValue: next });
      entry.value = next;
      return delay(list);
    }
    return api.put<EditableList>(`/admin/lists/${id}/entries/${entryId}`, { value });
  },

  async reasonLists(): Promise<ReasonList[]> {
    if (useMocks) return delay(reasonLists, 150);
    return api.get<ReasonList[]>("/admin/reason-lists");
  },

  /** ADMIN_REASON_LISTS (AP 4.4): Super Admin only; a list always keeps at least one reason. */
  async updateReasonList(id: string, reasons: string[]): Promise<ReasonList> {
    if (useMocks) {
      const list = reasonLists.find((l) => l.id === id);
      if (!list) return fail(404, "NOT_FOUND", "Reason list not found.");
      const clean = Array.from(new Set(reasons.map((r) => r.trim()).filter(Boolean)));
      if (clean.length === 0) return fail(422, "EMPTY", "Every action needs at least one reason.");
      recordAudit({ action: "Reason list changed", target: list.label, oldValue: list.reasons.join(" · "), newValue: clean.join(" · ") });
      list.reasons = clean;
      return delay(list);
    }
    return api.put<ReasonList>(`/admin/reason-lists/${encodeURIComponent(id)}`, { reasons });
  },

  async templates(): Promise<Template[]> {
    if (useMocks) return delay(templates);
    return api.get<Template[]>("/admin/templates");
  },

  async updateTemplate(id: string, subject: string, body: string): Promise<Template> {
    if (useMocks) {
      const t = templates.find((x) => x.id === id);
      if (!t) return fail(404, "NOT_FOUND", "Template not found.");
      recordAudit({ action: "Template edited", target: t.name, oldValue: t.subject, newValue: subject });
      Object.assign(t, { subject, body, updatedAt: new Date().toISOString(), updatedBy: currentActor().name });
      return delay(t);
    }
    return api.put<Template>(`/admin/templates/${id}`, { subject, body });
  },

  async legalPages(): Promise<LegalPage[]> {
    if (useMocks) return delay(legalPages);
    return api.get<LegalPage[]>("/admin/legal-pages");
  },

  /** PRD-02 5.5: one action that marks the new version "material" or "small". */
  async publishLegal(id: string, change: "material" | "small", body: string): Promise<LegalPage> {
    if (useMocks) {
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
      pushAlert({ type: "legal_published", severity: change === "material" ? "warning" : "info", title: `${p.title} version ${p.version} published`, description: change === "material" ? "Material change: every user must accept it. Super Admins were emailed." : "Small change: no re-acceptance needed. Super Admins were emailed.", href: "/settings", kind: "general", emailed: true });
      return delay(p);
    }
    return api.post<LegalPage>(`/admin/legal-pages/${id}/publish`, { change, body });
  },

  async emergency(): Promise<EmergencyState> {
    if (useMocks) return delay(emergency, 150);
    return api.get<EmergencyState>("/admin/emergency");
  },

  /** AP 11.4 emergency switches. Marketing paused by the brake restarts only by hand. */
  async setEmergency(which: EmergencySwitch, on: boolean): Promise<EmergencyState> {
    if (useMocks) {
      const actor = currentActor();
      if (which === "chat") emergency.chatPaused = on;
      if (which === "admin_logins") emergency.adminLoginsPaused = on;
      if (which === "marketing") {
        emergency.marketingPaused = on;
        if (!on) emergency.marketingPausedByBrake = false;
        marketingStatus.state = on ? "Paused" : "On";
        marketingStatus.pausedBy = on ? actor.name : null;
        marketingStatus.pausedAt = on ? new Date().toISOString() : null;
        marketingStatus.pausedByBrake = emergency.marketingPausedByBrake;
        // AP 5.6: a news email mid-send stops; the rest are not sent and it is never resumed automatically.
        if (on) newsEmails.filter((e) => e.state === "Sending").forEach((e) => (e.state = "Stopped"));
      }
      emergency.changedAt = new Date().toISOString();
      emergency.changedBy = actor.name;
      const names = { chat: "Chat sending", admin_logins: "New admin logins", marketing: "Marketing email" };
      recordAudit({ action: `${names[which]} ${on ? "paused" : "restarted"}`, target: "Emergency switch", oldValue: on ? "On" : "Paused", newValue: on ? "Paused" : "On" });
      return delay(emergency);
    }
    return api.post<EmergencyState>(`/admin/emergency/${which}`, { on });
  },
};
