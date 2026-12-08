import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { CatalogListsService } from "../catalog/catalog-lists.service";
import { PrismaService } from "../prisma/prisma.service";
import { floor } from "./analytics.service";

type Cell = string | number;
interface RowAction {
  kind: "add_language" | "remove_suggestion";
  value: string;
}
export interface PassiveReportView {
  slug: string;
  generatedAt: string;
  tables: { title: string; columns: string[]; rows: Cell[][]; privateColumns?: number[] }[];
  rowActions?: (RowAction | null)[];
}

export const PASSIVE_SLUGS = ["typed-language", "same-name", "unsorted-products", "new-product-names"] as const;
/** BL 4.13.8: live listings carrying a typed product name before it becomes a suggestion. */
const SUGGEST_MIN = 10;
const REMOVED_KEY = "suggestions-removed";

interface Counted {
  name: string;
  n: bigint | number;
}

/** Passive reports (AP 4.15, BL 11.8): nothing waits on them. Each row may carry one list action. */
@Injectable()
export class PassiveReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lists: CatalogListsService,
  ) {}

  async get(slug: string): Promise<PassiveReportView> {
    const generatedAt = new Date().toISOString();
    switch (slug) {
      case "typed-language": {
        const [rows, known] = await Promise.all([
          this.prisma.$queryRaw<Counted[]>`SELECT trim(l) AS name, count(*) AS n FROM "Business" b, unnest(b."languages") AS l WHERE b."status" = 'LIVE' AND trim(l) <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 200`,
          this.lists.values("business-languages"),
        ]);
        const have = new Set(known.map((k) => k.toLowerCase()));
        const pending = rows.filter((r) => !have.has(r.name.toLowerCase()));
        return {
          slug,
          generatedAt,
          tables: [{ title: "Languages typed that are not on the business-language list", columns: ["Typed language", "Listings"], rows: pending.map((r) => [r.name, floor(Number(r.n))]), privateColumns: [1] }],
          rowActions: pending.map((r) => ({ kind: "add_language", value: r.name })),
        };
      }
      case "same-name": {
        const rows = await this.prisma.$queryRaw<{ name: string; city: string; n: bigint }[]>`SELECT b."name" AS name, l."cityName" AS city, count(*) AS n FROM "Business" b JOIN "BusinessLocation" l ON l."businessId" = b."id" WHERE b."status" = 'LIVE' GROUP BY lower(b."name"), b."name", l."cityName" HAVING count(*) > 1 ORDER BY 3 DESC LIMIT 100`;
        return { slug, generatedAt, tables: [{ title: "Listings sharing a name in one city", columns: ["Name", "City", "Listings"], rows: rows.map((r) => [r.name, r.city, Number(r.n)]) }] };
      }
      case "unsorted-products": {
        const rows = await this.productCounts();
        return { slug, generatedAt, tables: [{ title: "Typed product names, most common first", columns: ["Product name", "Listings using it"], rows: rows.slice(0, 100).map((r) => [r.name, Number(r.n)]) }] };
      }
      case "new-product-names": {
        await this.lists.syncProductSuggestions();
        const counts = await this.productCounts();
        const [pool, removed] = await Promise.all([this.lists.values("product-suggestions"), this.removedSuggestions()]);
        const inPool = new Set(pool.map((p) => p.toLowerCase()));
        const gone = new Set(removed.map((p) => p.toLowerCase()));
        const rows = counts.filter((c) => Number(c.n) >= SUGGEST_MIN).slice(0, 100);
        return {
          slug,
          generatedAt,
          tables: [{ title: `Product names typed by ${SUGGEST_MIN} or more live listings`, columns: ["Product name", "Live listings", "Suggestion?"], rows: rows.map((r) => [r.name, Number(r.n), inPool.has(r.name.toLowerCase()) ? "Yes" : gone.has(r.name.toLowerCase()) ? "Removed" : "Not yet"]) }],
          rowActions: rows.map((r) => (inPool.has(r.name.toLowerCase()) ? { kind: "remove_suggestion", value: r.name } : null)),
        };
      }
      default:
        throw new NotFoundException("This report has no data source.");
    }
  }

  /** One tap: add a typed language to the list, or take a name out of the suggestion pool. */
  async rowAction(principal: Principal, action: RowAction, client?: ClientInfoValue) {
    if (action.kind === "add_language") {
      await this.lists.add(principal, "business-languages", action.value, "Added from the passive report (one-tap row action)", client);
      return { ok: true };
    }
    if (action.kind === "remove_suggestion") {
      const pool = await this.lists.one("product-suggestions");
      const entry = pool.entries.find((e) => e.value.toLowerCase() === action.value.toLowerCase());
      if (!entry) throw new NotFoundException("That name is not in the suggestion pool.");
      await this.lists.remove(principal, "product-suggestions", entry.id, "Removed from the passive report (one-tap row action)", client);
      const removed = await this.removedSuggestions();
      await this.prisma.adminDocument.upsert({ where: { key: REMOVED_KEY }, create: { key: REMOVED_KEY, value: [...removed, entry.value], updatedById: principal.id }, update: { value: [...removed, entry.value], version: { increment: 1 }, updatedById: principal.id } });
      return { ok: true };
    }
    throw new BadRequestException("Unknown action.");
  }

  private productCounts() {
    return this.prisma.$queryRaw<Counted[]>`SELECT lower(trim(p)) AS name, count(*) AS n FROM "Business" b, unnest(b."products") AS p WHERE b."status" = 'LIVE' AND trim(p) <> '' GROUP BY 1 ORDER BY 2 DESC LIMIT 500`;
  }

  private async removedSuggestions(): Promise<string[]> {
    const row = await this.prisma.adminDocument.findUnique({ where: { key: REMOVED_KEY } });
    return Array.isArray(row?.value) ? (row!.value as string[]) : [];
  }
}
