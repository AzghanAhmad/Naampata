import { savePercent } from "./store-prices.logic";
import { StorePricesService } from "./store-prices.service";

describe("savePercent", () => {
  it("computes a positive whole percent from saved prices", () => {
    expect(savePercent(499, 4999)).toBe(17);
    expect(savePercent(1000, 9600)).toBe(20);
  });
  it("is null when there is no saving or input is bad", () => {
    expect(savePercent(1000, 12000)).toBeNull();
    expect(savePercent(1000, 13000)).toBeNull();
    expect(savePercent(0, 100)).toBeNull();
  });
});

describe("StorePricesService.lookup", () => {
  const row = { countryCode: "PK", currency: "USD", monthlyMinor: 499, yearlyMinor: 4999, source: "STORE", savedAt: new Date(), updatedBy: null };
  const make = (found: unknown) => new StorePricesService({ storePrice: { findUnique: jest.fn().mockResolvedValue(found) } } as never, {} as never);
  it("returns the saved copy", async () => {
    const r = await make(row).lookup("pk");
    expect(r.price?.monthlyMinor).toBe(499);
    expect(r.price?.savePercent).toBe(17);
  });
  it("returns null price when none saved or country invalid", async () => {
    expect((await make(null).lookup("PK")).price).toBeNull();
    expect((await make(row).lookup("")).price).toBeNull();
  });
});

describe("StorePricesService audit reason", () => {
  const admin = { id: "a1", email: "a@x.test", roles: ["SUPER_ADMIN"] } as never;
  const setup = () => {
    const tx = { storePrice: { upsert: jest.fn().mockResolvedValue({ id: "p1", countryCode: "PK", currency: "USD", monthlyMinor: 499, yearlyMinor: 4999, source: "STORE", savedAt: new Date(), updatedBy: "a1" }), delete: jest.fn() } };
    const prisma = {
      storePrice: { findUnique: jest.fn().mockResolvedValue({ id: "p1", currency: "USD", monthlyMinor: 1, yearlyMinor: 2 }) },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
    };
    const audit = { recordInTx: jest.fn() };
    return { svc: new StorePricesService(prisma as never, audit as never), audit };
  };
  it("stores the reason when a price is saved", async () => {
    const { svc, audit } = setup();
    await svc.upsert(admin, "pk", { currency: "usd", monthlyMinor: 499, yearlyMinor: 4999, reason: "Copied from the store" });
    expect(audit.recordInTx.mock.calls[0][1]).toMatchObject({ action: "STORE_PRICE_UPDATED", reason: "Copied from the store" });
  });
  it("stores the reason when a price is removed", async () => {
    const { svc, audit } = setup();
    await svc.remove(admin, "pk", "Country no longer sold", undefined);
    expect(audit.recordInTx.mock.calls[0][1]).toMatchObject({ action: "STORE_PRICE_REMOVED", reason: "Country no longer sold" });
  });
});
