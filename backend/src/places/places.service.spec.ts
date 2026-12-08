import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { PlacesService } from "./places.service";

const manager: Principal = { id: "a1", type: "ADMIN", email: "", roles: ["LIST_MANAGER"], permissions: ["places.manage"] };
const superAdmin: Principal = { ...manager, roles: ["SUPER_ADMIN"] };

describe("PlacesService", () => {
  let prisma: Record<string, any>;
  let service: PlacesService;
  const audit = { recordInTx: jest.fn() };
  const city = { id: "c1", countryCode: "PK", name: "Lahore", hidden: false, radiusKm: 20 };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma = {
      city: { findUnique: jest.fn().mockResolvedValue(city), update: jest.fn().mockResolvedValue({ ...city, radiusKm: 30 }) },
      region: { findUnique: jest.fn() },
      businessLocation: { count: jest.fn().mockResolvedValue(12) },
    };
    prisma.$transaction = jest.fn(async (fn: (t: unknown) => unknown) => fn(prisma));
    const mod = await Test.createTestingModule({ providers: [PlacesService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }] }).compile();
    service = mod.get(PlacesService);
  });

  it("updates a city with an audit row holding old and new values and the affected count", async () => {
    const out = await service.updateCity(manager, "c1", { radiusKm: 30 });
    expect(out.affectedListings).toBe(12);
    expect(prisma.city.update.mock.calls[0][0].data).toMatchObject({ radiusKm: 30, radiusIsManual: true });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "CITY_UPDATED", oldValue: city, newValue: expect.objectContaining({ radiusKm: 30 }), metadata: { affectedListings: 12 } }));
  });

  it("lets only a Super Admin hide a city", async () => {
    await expect(service.updateCity(manager, "c1", { hidden: true })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.updateCity(superAdmin, "c1", { hidden: true })).resolves.toBeDefined();
  });

  it("hides a hidden city from the public but not from place managers", async () => {
    prisma.city.findUnique.mockResolvedValue({ ...city, hidden: true });
    await expect(service.city("c1", undefined)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.city("c1", manager)).resolves.toMatchObject({ id: "c1" });
  });

  describe("cities list for the place dialog", () => {
    const q = (extra: object) => ({ page: 1, limit: 3, sortOrder: "desc", ...extra }) as never;
    beforeEach(() => {
      prisma.$transaction = jest.fn(async (ops: unknown) => (Array.isArray(ops) ? Promise.all(ops) : ops));
      prisma.country = { findUnique: jest.fn().mockResolvedValue({ code: "PK" }) };
      prisma.region.findFirst = jest.fn().mockResolvedValue({ id: "r-punjab" });
    });

    it("orders by population (largest first) when nothing is typed and resolves a region name", async () => {
      prisma.city.findMany = jest.fn().mockResolvedValue([]);
      prisma.city.count = jest.fn().mockResolvedValue(0);
      await service.cities("pk", q({ region: "Punjab" }));
      const args = prisma.city.findMany.mock.calls[0][0];
      expect(args.orderBy[0]).toEqual({ population: { sort: "desc", nulls: "last" } });
      expect(args.where).toMatchObject({ countryCode: "PK", hidden: false, regionId: "r-punjab" });
    });

    it("lists names that start with the search before names that only contain it, across pages", async () => {
      prisma.city.count = jest.fn().mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      prisma.city.findMany = jest.fn().mockResolvedValueOnce([{ name: "Gujranwala" }, { name: "Gujrat" }]).mockResolvedValueOnce([{ name: "Ahmed Gujar" }]);
      const out = await service.cities("PK", q({ q: "guj" }));
      expect(out.data.map((c: { name: string }) => c.name)).toEqual(["Gujranwala", "Gujrat", "Ahmed Gujar"]);
      expect(out.meta.total).toBe(7);
      expect(prisma.city.findMany.mock.calls[1][0]).toMatchObject({ skip: 0, take: 1 });
    });
  });
});

