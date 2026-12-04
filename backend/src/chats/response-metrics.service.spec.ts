import { computeMetrics, median, publicResponse, ResponseMetricsService } from "./response-metrics.service";

const t0 = new Date("2026-12-01T00:00:00Z");
const at = (min: number) => new Date(t0.getTime() + min * 60_000);
const lead = (reply: number | null) => ({ startedAt: t0, repliedAt: reply === null ? null : at(reply) });

describe("response metrics", () => {
  it("median handles odd, even and empty", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it("shows nothing below 5 leads", () => {
    const m = computeMetrics([lead(1), lead(2), lead(3), lead(4)]);
    expect(m).toMatchObject({ medianMinutes: null, rate: null, fastResponse: false, leads: 4 });
    expect(publicResponse(m)).toEqual({ responseMinutes: null, fastResponse: false });
  });
  it("median over replied leads and rate over all leads", () => {
    const m = computeMetrics([lead(10), lead(20), lead(30), lead(null), lead(null)]);
    expect(m.medianMinutes).toBe(20);
    expect(m.rate).toBe(0.6);
    expect(m.fastResponse).toBe(true);
  });
  it("fast response needs a median strictly inside 60 minutes", () => {
    expect(computeMetrics([lead(60), lead(60), lead(60), lead(60), lead(60)]).fastResponse).toBe(false);
    expect(computeMetrics([lead(59), lead(59), lead(59), lead(59), lead(59)]).fastResponse).toBe(true);
    expect(computeMetrics([lead(null), lead(null), lead(null), lead(null), lead(null)])).toMatchObject({ medianMinutes: null, rate: 0, fastResponse: false });
  });
  it("ignores a reply dated before the lead", () => {
    expect(computeMetrics([lead(-5), lead(10), lead(10), lead(10), lead(10)]).replied).toBe(4);
  });
  it("queries the 30 day window once and caches", async () => {
    const q = jest
      .fn()
      .mockResolvedValueOnce([1, 2, 3].map((i) => ({ businessId: "b1", startedAt: at(i), repliedAt: at(i + 10) })))
      .mockResolvedValueOnce([
        { businessId: "b1", startedAt: at(1), repliedAt: null },
        { businessId: "b1", startedAt: at(2), repliedAt: at(32) },
      ]);
    const svc = new ResponseMetricsService({ $queryRaw: q } as never);
    const now = new Date("2026-12-04T00:00:00Z");
    const m = await svc.forBusiness("b1", now);
    expect(m).toMatchObject({ leads: 5, replied: 4, medianMinutes: 10, rate: 0.8 });
    const since = (q.mock.calls[0][0] as { values: unknown[] }).values.find((v) => v instanceof Date) as Date;
    expect(now.getTime() - since.getTime()).toBe(30 * 86_400_000);
    await svc.forBusiness("b1", now);
    expect(q).toHaveBeenCalledTimes(2);
  });
});
