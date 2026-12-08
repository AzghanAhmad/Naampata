import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { adminActor } from "../admin/admin-helpers";
import { AuditService } from "../audit/audit.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { savePercent } from "./store-prices.logic";

export interface StorePriceInput { currency: string; monthlyMinor: number; yearlyMinor: number; reason: string }

const view = (p: { countryCode: string; currency: string; monthlyMinor: number; yearlyMinor: number; source: string; savedAt: Date; updatedBy: string | null }) => ({
  countryCode: p.countryCode, currency: p.currency, monthlyMinor: p.monthlyMinor, yearlyMinor: p.yearlyMinor, source: p.source, savedAt: p.savedAt, updatedBy: p.updatedBy,
  savePercent: savePercent(p.monthlyMinor, p.yearlyMinor),
});

/** Saved copy of store prices. Only an admin enters them, as copied from the store; nothing is seeded or invented (SP 4.2.3). */
@Injectable()
export class StorePricesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** Public lookup: the saved copy for the country, or `{ price: null }` when none exists. */
  async lookup(country?: string) {
    const code = (country ?? "").trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return { countryCode: code, price: null };
    const row = await this.prisma.storePrice.findUnique({ where: { countryCode: code } });
    return { countryCode: code, price: row ? view(row) : null };
  }

  async list() {
    const rows = await this.prisma.storePrice.findMany({ orderBy: { countryCode: "asc" } });
    return rows.map(view);
  }

  async upsert(admin: Principal, country: string, input: StorePriceInput, client?: ClientInfoValue) {
    const code = country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) throw new BadRequestException("Country must be a 2-letter code.");
    const currency = input.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new BadRequestException("Currency must be a 3-letter code.");
    if (!Number.isInteger(input.monthlyMinor) || !Number.isInteger(input.yearlyMinor) || input.monthlyMinor <= 0 || input.yearlyMinor <= 0) throw new BadRequestException("Prices must be positive amounts.");
    const old = await this.prisma.storePrice.findUnique({ where: { countryCode: code } });
    const data = { currency, monthlyMinor: input.monthlyMinor, yearlyMinor: input.yearlyMinor, source: "STORE", savedAt: new Date(), updatedBy: admin.id };
    const row = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.storePrice.upsert({ where: { countryCode: code }, create: { countryCode: code, ...data }, update: data });
      await this.audit.recordInTx(tx, {
        ...adminActor(admin, client), action: old ? "STORE_PRICE_UPDATED" : "STORE_PRICE_SAVED", resourceType: "StorePrice", resourceId: saved.id,
        oldValue: old ? { currency: old.currency, monthlyMinor: old.monthlyMinor, yearlyMinor: old.yearlyMinor } : undefined,
        newValue: { countryCode: code, currency, monthlyMinor: data.monthlyMinor, yearlyMinor: data.yearlyMinor }, note: "Saved store copy", reason: input.reason,
      });
      return saved;
    });
    return view(row);
  }

  async remove(admin: Principal, country: string, reason: string, client?: ClientInfoValue) {
    const code = country.trim().toUpperCase();
    const old = await this.prisma.storePrice.findUnique({ where: { countryCode: code } });
    if (!old) throw new NotFoundException("No saved price for this country.");
    await this.prisma.$transaction(async (tx) => {
      await tx.storePrice.delete({ where: { countryCode: code } });
      await this.audit.recordInTx(tx, { ...adminActor(admin, client), action: "STORE_PRICE_REMOVED", resourceType: "StorePrice", resourceId: old.id, oldValue: { countryCode: code, currency: old.currency, monthlyMinor: old.monthlyMinor, yearlyMinor: old.yearlyMinor }, reason });
    });
    return { removed: true };
  }
}
