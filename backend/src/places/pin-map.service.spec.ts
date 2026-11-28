import { HttpException } from "@nestjs/common";
import { PinMapService } from "./pin-map.service";

function setup(opts: { createdDaysAgo: number; used: number; base?: number }) {
  const now = new Date("2026-11-28T12:00:00Z");
  const rows = new Map<string, number>();
  const key = "u1";
  if (opts.used) rows.set(key, opts.used);
  const tx = {
    pinMapLoad: {
      findUnique: jest.fn(async () => (rows.has(key) ? { count: rows.get(key) } : null)),
      upsert: jest.fn(async () => {
        rows.set(key, (rows.get(key) ?? 0) + 1);
        return { count: rows.get(key) };
      }),
    },
  };
  const prisma = {
    user: { findUnique: jest.fn(async () => ({ createdAt: new Date(now.getTime() - opts.createdDaysAgo * 86400_000) })) },
    $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const settings = { get: jest.fn(async () => opts.base ?? 20) };
  return { service: new PinMapService(prisma as never, settings as never), now, tx };
}

describe("PinMapService", () => {
  it("allows and counts an open under the limit", async () => {
    const { service, now, tx } = setup({ createdDaysAgo: 30, used: 3 });
    await expect(service.registerLoad("u1", now)).resolves.toEqual({ allowed: true, used: 4, limit: 20 });
    expect(tx.pinMapLoad.upsert).toHaveBeenCalledTimes(1);
  });

  it("refuses with 429 once the daily allowance is used", async () => {
    const { service, now, tx } = setup({ createdDaysAgo: 30, used: 20 });
    await expect(service.registerLoad("u1", now)).rejects.toMatchObject({ status: 429 });
    expect(tx.pinMapLoad.upsert).not.toHaveBeenCalled();
  });

  it("halves the allowance for an account younger than 7 days", async () => {
    const { service, now } = setup({ createdDaysAgo: 2, used: 10 });
    await expect(service.registerLoad("u1", now)).rejects.toBeInstanceOf(HttpException);
    const { service: s2, now: n2 } = setup({ createdDaysAgo: 2, used: 9 });
    await expect(s2.registerLoad("u1", n2)).resolves.toMatchObject({ limit: 10, used: 10 });
  });
});
