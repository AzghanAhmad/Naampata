import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { slugify } from "../common/utils/slug";
import { PrismaService } from "../prisma/prisma.service";
import { DOC, DOMAIN_PATTERN, LIST_BY_ID, LIST_DEFS, ListDef } from "./catalog.constants";

export interface ListEntryView {
  id: string;
  value: string;
  addedBy: string;
  addedAt: string;
}

export interface ListView {
  id: string;
  name: string;
  description: string;
  specRef: string;
  canAdd: boolean;
  canRemove: boolean;
  canRename: boolean;
  entries: ListEntryView[];
}

const isUniqueError = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

@Injectable()
export class CatalogListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async all(): Promise<ListView[]> {
    return Promise.all(LIST_DEFS.map((d) => this.view(d)));
  }

  async one(id: string): Promise<ListView> {
    return this.view(this.def(id));
  }

  /** For other modules: the plain values of one entries-backed list (for example the blocked link domains). */
  async values(listId: string): Promise<string[]> {
    const def = this.def(listId);
    await this.seedOnce(def);
    if (def.backing !== "entries") return (await this.view(def)).entries.map((e) => e.value);
    const rows = await this.prisma.listEntry.findMany({ where: { listId }, orderBy: { createdAt: "asc" }, select: { value: true } });
    return rows.map((r) => r.value);
  }

  async add(principal: Principal, id: string, rawValue: string, reason: string, client?: ClientInfoValue): Promise<ListView> {
    const def = this.def(id);
    if (!def.canAdd) throw new BadRequestException(`${def.name} does not allow adding entries.`);
    const value = this.clean(def, rawValue);
    await this.seedOnce(def);

    if (def.backing === "entries") {
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.listEntry.create({ data: { listId: def.id, value, valueKey: value.toLowerCase(), addedById: principal.id } });
          await this.log(tx, principal, client, reason, "LIST_ENTRY_ADDED", def, { newValue: value });
        });
      } catch (e) {
        if (isUniqueError(e)) throw new ConflictException("This entry is already on the list.");
        throw e;
      }
    } else if (def.backing === "businessCategory") {
      const slug = slugify(value);
      if (!slug) throw new BadRequestException("The name needs at least one letter or digit.");
      const dup = await this.prisma.businessCategory.findFirst({ where: { OR: [{ slug }, { name: { equals: value, mode: "insensitive" } }] }, select: { id: true } });
      if (dup) throw new ConflictException("This entry is already on the list.");
      const last = await this.prisma.businessCategory.aggregate({ where: { parentId: null }, _max: { sortOrder: true } });
      await this.prisma.$transaction(async (tx) => {
        await tx.businessCategory.create({ data: { name: value, slug, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_ADDED", def, { newValue: value });
      });
    } else {
      const slug = slugify(value);
      if (!slug) throw new BadRequestException("The name needs at least one letter or digit.");
      const kinds = def.kinds ?? [];
      const dup = await this.prisma.listingCategory.findFirst({ where: { kind: { in: kinds }, OR: [{ slug }, { name: { equals: value, mode: "insensitive" } }] }, select: { id: true } });
      if (dup) throw new ConflictException("This entry is already on the list.");
      const last = await this.prisma.listingCategory.aggregate({ where: { kind: { in: kinds } }, _max: { sortOrder: true } });
      await this.prisma.$transaction(async (tx) => {
        for (const kind of kinds) await tx.listingCategory.create({ data: { kind, name: value, slug, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_ADDED", def, { newValue: value });
      });
    }
    return this.view(def);
  }

  async rename(principal: Principal, id: string, entryId: string, rawValue: string, reason: string, client?: ClientInfoValue): Promise<ListView> {
    const def = this.def(id);
    if (!def.canRename) throw new BadRequestException(`${def.name} does not allow renaming entries.`);
    const value = this.clean(def, rawValue);

    if (def.backing === "entries") {
      const row = await this.entry(def, entryId);
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.listEntry.update({ where: { id: row.id }, data: { value, valueKey: value.toLowerCase() } });
          await this.log(tx, principal, client, reason, "LIST_ENTRY_RENAMED", def, { oldValue: row.value, newValue: value });
        });
      } catch (e) {
        if (isUniqueError(e)) throw new ConflictException("This entry is already on the list.");
        throw e;
      }
    } else if (def.backing === "businessCategory") {
      const row = await this.prisma.businessCategory.findUnique({ where: { id: entryId } });
      if (!row) throw new NotFoundException("Entry not found.");
      const dup = await this.prisma.businessCategory.findFirst({ where: { id: { not: row.id }, name: { equals: value, mode: "insensitive" } }, select: { id: true } });
      if (dup) throw new ConflictException("This entry is already on the list.");
      // The slug stays: it is part of public links.
      await this.prisma.$transaction(async (tx) => {
        await tx.businessCategory.update({ where: { id: row.id }, data: { name: value } });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_RENAMED", def, { oldValue: row.name, newValue: value });
      });
    } else {
      const row = await this.prisma.listingCategory.findUnique({ where: { id: entryId } });
      if (!row || !def.kinds?.includes(row.kind)) throw new NotFoundException("Entry not found.");
      const dup = await this.prisma.listingCategory.findFirst({ where: { kind: { in: def.kinds }, slug: { not: row.slug }, name: { equals: value, mode: "insensitive" } }, select: { id: true } });
      if (dup) throw new ConflictException("This entry is already on the list.");
      await this.prisma.$transaction(async (tx) => {
        await tx.listingCategory.updateMany({ where: { kind: { in: def.kinds }, slug: row.slug }, data: { name: value } });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_RENAMED", def, { oldValue: row.name, newValue: value });
      });
    }
    return this.view(def);
  }

  async remove(principal: Principal, id: string, entryId: string, reason: string, client?: ClientInfoValue): Promise<ListView> {
    const def = this.def(id);
    if (!def.canRemove) throw new BadRequestException(`${def.name} does not allow removing entries.`);

    if (def.backing === "entries") {
      const row = await this.entry(def, entryId);
      await this.prisma.$transaction(async (tx) => {
        await tx.listEntry.delete({ where: { id: row.id } });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_REMOVED", def, { oldValue: row.value });
      });
    } else if (def.backing === "businessCategory") {
      const row = await this.prisma.businessCategory.findUnique({ where: { id: entryId }, include: { _count: { select: { businesses: true, children: true } } } });
      if (!row) throw new NotFoundException("Entry not found.");
      if (row._count.businesses > 0) throw new ConflictException(`${row._count.businesses} business(es) use this category, so it cannot be removed. Rename it instead.`);
      if (row._count.children > 0) throw new ConflictException("This category has sub-categories. Remove those first.");
      await this.prisma.$transaction(async (tx) => {
        await tx.businessCategory.delete({ where: { id: row.id } });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_REMOVED", def, { oldValue: row.name });
      });
    } else {
      const row = await this.prisma.listingCategory.findUnique({ where: { id: entryId } });
      if (!row || !def.kinds?.includes(row.kind)) throw new NotFoundException("Entry not found.");
      const where = { kind: { in: def.kinds }, slug: row.slug };
      const used = await this.prisma.listing.count({ where: { category: { is: where } } });
      await this.prisma.$transaction(async (tx) => {
        // A category that listings still carry is hidden, not deleted: it stays on them, and is no longer offered for new ones (AU 11.2).
        if (used > 0) await tx.listingCategory.updateMany({ where, data: { hidden: true } });
        else await tx.listingCategory.deleteMany({ where });
        await this.log(tx, principal, client, reason, "LIST_ENTRY_REMOVED", def, { oldValue: row.name }, used > 0 ? { hiddenInstead: true, listings: used } : undefined);
      });
    }
    return this.view(def);
  }

  /* ----------------------------------------------------------------------------------------------------------------- */

  private def(id: string): ListDef {
    const def = LIST_BY_ID.get(id);
    if (!def) throw new NotFoundException("List not found.");
    return def;
  }

  private clean(def: ListDef, raw: string): string {
    const value = raw.trim().replace(/\s+/g, " ");
    if (!value) throw new BadRequestException("The entry cannot be empty.");
    if (value.length > 120) throw new BadRequestException("The entry is too long (120 characters at most).");
    if (def.format === "domain" && !DOMAIN_PATTERN.test(value)) throw new BadRequestException("Enter a domain such as example.com.");
    if (def.format === "pair" && !/\S\s*(=|·)\s*\S/.test(value)) throw new BadRequestException("Enter a pair written like “word = synonym” or “A · B”.");
    return def.format === "domain" ? value.toLowerCase() : value;
  }

  private async entry(def: ListDef, entryId: string) {
    if (!/^[0-9a-f-]{36}$/i.test(entryId)) throw new NotFoundException("Entry not found.");
    const row = await this.prisma.listEntry.findFirst({ where: { id: entryId, listId: def.id } });
    if (!row) throw new NotFoundException("Entry not found.");
    return row;
  }

  private log(tx: Prisma.TransactionClient, principal: Principal, client: ClientInfoValue | undefined, reason: string, action: string, def: ListDef, change: { oldValue?: string; newValue?: string }, metadata?: Record<string, unknown>) {
    return this.audit.recordInTx(tx, { ...adminActor(principal, client), action, resourceType: "List", resourceId: def.id, oldValue: change.oldValue, newValue: change.newValue, note: def.name, reason, metadata });
  }

  /** Product names typed by enough live listings (BL 4.13.8) join the suggestion pool; a name a List Manager removed stays out. */
  async syncProductSuggestions(): Promise<number> {
    const min = 10;
    const [counts, pool, removedRow] = await Promise.all([
      this.prisma.$queryRaw<{ name: string; n: bigint }[]>`SELECT lower(trim(p)) AS name, count(*) AS n FROM "Business" b, unnest(b."products") AS p WHERE b."status" = 'LIVE' AND trim(p) <> '' GROUP BY 1 HAVING count(*) >= ${min} ORDER BY 2 DESC LIMIT 500`,
      this.prisma.listEntry.findMany({ where: { listId: "product-suggestions" }, select: { valueKey: true } }),
      this.prisma.adminDocument.findUnique({ where: { key: "suggestions-removed" } }),
    ]);
    const removed = Array.isArray(removedRow?.value) ? (removedRow!.value as string[]) : [];
    const skip = new Set([...pool.map((p) => p.valueKey), ...removed.map((r) => r.toLowerCase())]);
    const fresh = counts.filter((c) => !skip.has(c.name));
    if (fresh.length) await this.prisma.listEntry.createMany({ data: fresh.map((c) => ({ listId: "product-suggestions", value: c.name.slice(0, 200), valueKey: c.name.slice(0, 200) })), skipDuplicates: true });
    return fresh.length;
  }

  /** Writes the launch entries of a list once; a list a Super Admin has emptied stays empty. */
  private async seedOnce(def: ListDef) {
    if (def.backing !== "entries" || !def.defaults?.length) return;
    const key = DOC.seeded(def.id);
    if (await this.prisma.adminDocument.findUnique({ where: { key }, select: { key: true } })) return;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.adminDocument.create({ data: { key, value: true } });
        await tx.listEntry.createMany({ data: def.defaults!.map((value) => ({ listId: def.id, value, valueKey: value.toLowerCase() })), skipDuplicates: true });
      });
    } catch (e) {
      if (!isUniqueError(e)) throw e; // a second request seeded it first
    }
  }

  private async view(def: ListDef): Promise<ListView> {
    const base = { id: def.id, name: def.name, description: def.description, specRef: def.specRef, canAdd: def.canAdd, canRemove: def.canRemove, canRename: def.canRename };
    if (def.backing === "entries") {
      await this.seedOnce(def);
      if (def.id === "product-suggestions") await this.syncProductSuggestions().catch(() => 0);
      const rows = await this.prisma.listEntry.findMany({ where: { listId: def.id }, orderBy: [{ createdAt: "desc" }, { value: "asc" }], take: 5000 });
      const ids = [...new Set(rows.map((r) => r.addedById).filter((x): x is string => !!x))];
      const admins = ids.length ? await this.prisma.adminUser.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
      const names = new Map(admins.map((a) => [a.id, a.name]));
      return { ...base, entries: rows.map((r) => ({ id: r.id, value: r.value, addedBy: r.addedById ? (names.get(r.addedById) ?? "Former admin") : "Launch list", addedAt: r.createdAt.toISOString() })) };
    }
    if (def.backing === "businessCategory") {
      const rows = await this.prisma.businessCategory.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
      return { ...base, entries: rows.map((r) => ({ id: r.id, value: r.name, addedBy: "System", addedAt: r.createdAt.toISOString() })) };
    }
    const rows = await this.prisma.listingCategory.findMany({ where: { kind: { in: def.kinds }, hidden: false }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
    // One entry per name even when the list spans two kinds (offers and events share one list).
    const seen = new Set<string>();
    const entries: ListEntryView[] = [];
    for (const r of rows) {
      if (seen.has(r.slug)) continue;
      seen.add(r.slug);
      entries.push({ id: r.id, value: r.name, addedBy: "System", addedAt: "" });
    }
    return { ...base, entries };
  }
}
