import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { DOC, EMERGENCY_SWITCHES, EmergencySwitch } from "./catalog.constants";

export interface ReasonListView {
  id: string;
  reasons: string[];
  updatedAt: string;
}

export interface TemplateView {
  id: string;
  subject: string;
  body: string;
  updatedAt: string;
  updatedBy: string;
}

export interface LegalHistoryItem {
  version: number;
  publishedAt: string;
  change: "material" | "small";
  by: string;
}

export interface LegalView {
  id: string;
  version: number;
  publishedAt: string;
  lastChange: "material" | "small";
  body: string;
  history: LegalHistoryItem[];
}

export interface EmergencyView {
  chatPaused: boolean;
  adminLoginsPaused: boolean;
  marketingPaused: boolean;
  marketingPausedByBrake: boolean;
  changedAt: string | null;
  changedBy: string | null;
}

const EMPTY_EMERGENCY: EmergencyView = { chatPaused: false, adminLoginsPaused: false, marketingPaused: false, marketingPausedByBrake: false, changedAt: null, changedBy: null };
const SWITCH_FIELD: Record<EmergencySwitch, "chatPaused" | "adminLoginsPaused" | "marketingPaused"> = { chat: "chatPaused", admin_logins: "adminLoginsPaused", marketing: "marketingPaused" };
const SWITCH_LABEL: Record<EmergencySwitch, string> = { chat: "Chat sending", admin_logins: "New admin logins", marketing: "Marketing email" };
const EMERGENCY_CACHE_MS = 5_000;

/** Reason lists, message templates, legal pages and emergency switches: small documents the admin panel edits. */
@Injectable()
export class CatalogDocsService {
  private emergencyCache: { value: EmergencyView; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /* ---- reason lists (AP 4.4) ---- */

  /** Only the lists an admin has changed; the panel keeps the launch lists itself. */
  async reasonLists(): Promise<ReasonListView[]> {
    const rows = await this.prisma.adminDocument.findMany({ where: { key: { startsWith: "reasons:" } } });
    return rows.map((r) => ({ id: r.key.slice("reasons:".length), reasons: (r.value as { reasons?: string[] }).reasons ?? [], updatedAt: r.updatedAt.toISOString() }));
  }

  /** True when `reason` is on the list for `actionKey` (for example "remove"): the saved list when a Super Admin changed it, else the launch list. */
  async reasonAllowed(actionKey: string, reason: string, launch: readonly string[]): Promise<boolean> {
    try {
      const row = await this.prisma.adminDocument.findUnique({ where: { key: DOC.reasons(`action:${actionKey}`) } });
      const saved = (row?.value as { reasons?: string[] } | undefined)?.reasons;
      return (saved?.length ? saved : launch).includes(reason);
    } catch {
      return launch.includes(reason);
    }
  }

  async setReasons(principal: Principal, id: string, reasons: string[], client?: ClientInfoValue): Promise<ReasonListView> {
    const clean = Array.from(new Set(reasons.map((r) => r.trim().replace(/\s+/g, " ")).filter(Boolean)));
    if (clean.length === 0) throw new BadRequestException("Every action needs at least one reason.");
    if (clean.some((r) => r.length > 120)) throw new BadRequestException("A reason is 120 characters at most.");
    const key = DOC.reasons(id);
    const row = await this.write(principal, key, { reasons: clean }, "REASON_LIST_CHANGED", id, undefined, client);
    return { id, reasons: clean, updatedAt: row.updatedAt.toISOString() };
  }

  /* ---- templates ---- */

  async templates(): Promise<TemplateView[]> {
    const rows = await this.prisma.adminDocument.findMany({ where: { key: { startsWith: "template:" } } });
    const names = await this.adminNames(rows.map((r) => r.updatedById));
    return rows.map((r) => this.template(r, names));
  }

  async setTemplate(principal: Principal, id: string, subject: string, body: string, client?: ClientInfoValue): Promise<TemplateView> {
    const s = subject.trim();
    const b = body.trim();
    if (!s || !b) throw new BadRequestException("A template needs a subject and a text.");
    const row = await this.write(principal, DOC.template(id), { subject: s, body: b }, "TEMPLATE_EDITED", id, undefined, client);
    return this.template(row, await this.adminNames([principal.id]));
  }

  /* ---- legal pages (PRD-02 5.5) ---- */

  async legalPages(): Promise<LegalView[]> {
    const rows = await this.prisma.adminDocument.findMany({ where: { key: { startsWith: "legal:" } } });
    return rows.map((r) => this.legal(r.key.slice("legal:".length), r.value as unknown as LegalStored));
  }

  /** One action publishes the next version and marks it material or small. */
  async publishLegal(principal: Principal, id: string, change: "material" | "small", body: string, reason: string, client?: ClientInfoValue): Promise<LegalView> {
    if (id === "lg-affiliate-policy") throw new BadRequestException("This page stays reserved and unpublished.");
    const text = body.trim();
    if (!text) throw new BadRequestException("The page text cannot be empty.");
    const key = DOC.legal(id);
    const view = await this.prisma.$transaction(async (tx) => {
      const row = await tx.adminDocument.findUnique({ where: { key } });
      const old = row ? (row.value as unknown as LegalStored) : null;
      const version = (old?.version ?? 0) + 1;
      const publishedAt = new Date().toISOString();
      const entry = { version, publishedAt, change, by: principal.email ?? principal.id };
      const next: LegalStored = { version, publishedAt, lastChange: change, body: text, history: [entry, ...(old?.history ?? [])].slice(0, 100) };
      await tx.adminDocument.upsert({
        where: { key },
        create: { key, value: next as unknown as Prisma.InputJsonValue, version, updatedById: principal.id },
        update: { value: next as unknown as Prisma.InputJsonValue, version, updatedById: principal.id },
      });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action: "LEGAL_PAGE_PUBLISHED", resourceType: "LegalPage", resourceId: id, oldValue: old ? { version: old.version } : undefined, newValue: { version, change }, reason });
      return this.legal(id, next);
    });
    return view;
  }

  /** Public text of one published legal page, for the website and apps. */
  async publicLegal(id: string): Promise<LegalView | null> {
    const row = await this.prisma.adminDocument.findUnique({ where: { key: DOC.legal(id) } });
    return row ? this.legal(id, row.value as unknown as LegalStored) : null;
  }

  /* ---- emergency switches (AP 11.4) ---- */

  async emergency(): Promise<EmergencyView> {
    const [row, marketing] = await Promise.all([
      this.prisma.adminDocument.findUnique({ where: { key: DOC.emergency } }),
      // Marketing email is paused and restarted through /marketing/pause, which keeps its own switch.
      this.prisma.platformSetting.findUnique({ where: { key: "marketing.paused" }, select: { value: true } }),
    ]);
    return { ...EMPTY_EMERGENCY, ...(row ? (row.value as Partial<EmergencyView>) : {}), marketingPaused: marketing?.value === true };
  }

  /** For the code paths a switch guards. Cached for a few seconds; a read failure never blocks the platform. */
  async isPaused(which: EmergencySwitch): Promise<boolean> {
    try {
      if (!this.emergencyCache || Date.now() - this.emergencyCache.at > EMERGENCY_CACHE_MS) this.emergencyCache = { value: await this.emergency(), at: Date.now() };
      return this.emergencyCache.value[SWITCH_FIELD[which]];
    } catch {
      return false;
    }
  }

  async setEmergency(principal: Principal, which: string, on: boolean, reason: string, client?: ClientInfoValue): Promise<EmergencyView> {
    if (!(EMERGENCY_SWITCHES as readonly string[]).includes(which)) throw new BadRequestException("Unknown switch.");
    const sw = which as EmergencySwitch;
    if (sw === "marketing") throw new BadRequestException("Marketing email is paused and restarted from the Marketing page (POST /marketing/pause).");
    const current = await this.emergency();
    const next: EmergencyView = { ...current, [SWITCH_FIELD[sw]]: on, changedAt: new Date().toISOString(), changedBy: principal.email ?? principal.id };
    await this.prisma.$transaction(async (tx) => {
      await tx.adminDocument.upsert({
        where: { key: DOC.emergency },
        create: { key: DOC.emergency, value: next as unknown as Prisma.InputJsonValue, updatedById: principal.id },
        update: { value: next as unknown as Prisma.InputJsonValue, version: { increment: 1 }, updatedById: principal.id },
      });
      await this.audit.recordInTx(tx, {
        ...adminActor(principal, client),
        action: on ? "EMERGENCY_SWITCH_PAUSED" : "EMERGENCY_SWITCH_RESTARTED",
        resourceType: "EmergencySwitch",
        resourceId: sw,
        oldValue: { paused: current[SWITCH_FIELD[sw]] },
        newValue: { paused: on },
        note: SWITCH_LABEL[sw],
        reason,
      });
    });
    this.emergencyCache = null;
    return next;
  }

  /* ---- helpers ---- */

  private async write(principal: Principal, key: string, value: Record<string, unknown>, action: string, resourceId: string, reason: string | undefined, client?: ClientInfoValue) {
    return this.prisma.$transaction(async (tx) => {
      const old = await tx.adminDocument.findUnique({ where: { key } });
      const row = await tx.adminDocument.upsert({
        where: { key },
        create: { key, value: value as Prisma.InputJsonValue, updatedById: principal.id },
        update: { value: value as Prisma.InputJsonValue, version: { increment: 1 }, updatedById: principal.id },
      });
      await this.audit.recordInTx(tx, { ...adminActor(principal, client), action, resourceType: key.split(":")[0], resourceId, oldValue: old?.value, newValue: value, reason });
      return row;
    });
  }

  private async adminNames(ids: (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    const rows = unique.length ? await this.prisma.adminUser.findMany({ where: { id: { in: unique } }, select: { id: true, name: true } }) : [];
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  private template(r: { key: string; value: Prisma.JsonValue; updatedAt: Date; updatedById: string | null }, names: Map<string, string>): TemplateView {
    const v = r.value as { subject?: string; body?: string };
    return { id: r.key.slice("template:".length), subject: v.subject ?? "", body: v.body ?? "", updatedAt: r.updatedAt.toISOString(), updatedBy: r.updatedById ? (names.get(r.updatedById) ?? "Former admin") : "" };
  }

  private legal(id: string, v: LegalStored): LegalView {
    return { id, version: v.version, publishedAt: v.publishedAt, lastChange: v.lastChange, body: v.body, history: v.history };
  }
}

interface LegalStored {
  version: number;
  publishedAt: string;
  lastChange: "material" | "small";
  body: string;
  history: LegalHistoryItem[];
}
