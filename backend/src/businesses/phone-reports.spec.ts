import { PhoneHideStatus } from "@prisma/client";
import { currentNumbers, evaluateReports, normalizeNumber } from "./phone-reports";
import { PhoneReportsService } from "./phone-reports.service";
import { toPublicView } from "./business-views";

const rule = { threshold: 5, windowDays: 30 };
const now = new Date("2026-12-05T00:00:00Z");
const day = (n: number) => new Date(now.getTime() - n * 86_400_000);
const rep = (k: string, ago = 1) => ({ reporterKeyHash: k, createdAt: day(ago) });

describe("evaluateReports", () => {
  it("hides at the threshold of distinct reporters, not before", () => {
    expect(evaluateReports(["a", "b", "c", "d"].map((k) => rep(k)), rule, now).hide).toBe(false);
    expect(evaluateReports(["a", "b", "c", "d", "e"].map((k) => rep(k)), rule, now)).toEqual({ distinct: 5, hide: true });
  });
  it("counts the same reporter once", () => {
    expect(evaluateReports(["a", "a", "a", "b", "b", "c"].map((k) => rep(k)), rule, now).distinct).toBe(3);
  });
  it("ignores reports outside the rolling window", () => {
    const r = [rep("a", 1), rep("b", 2), rep("c", 31), rep("d", 45), rep("e", 60)];
    expect(evaluateReports(r, rule, now)).toEqual({ distinct: 2, hide: false });
  });
  it("ignores reports before an admin restore", () => {
    const r = ["a", "b", "c", "d", "e"].map((k) => rep(k, 3));
    expect(evaluateReports(r, rule, now, day(2)).distinct).toBe(0);
  });
});

describe("numbers", () => {
  it("normalizes and rejects junk", () => {
    expect(normalizeNumber("00 92 300-1234567")).toBe("+923001234567");
    expect(normalizeNumber("abc")).toBeNull();
  });
  it("lists phone, whatsapp and extras with keys", () => {
    const n = currentNumbers({ contactPhone: "+923001234567", whatsapp: "+923007654321", serviceArea: { extras: { extraPhones: [{ label: "Sales", e164: "+923331112222" }] } } });
    expect(n.map((x) => x.key)).toEqual(["PHONE", "WHATSAPP", "EXTRA:0"]);
  });
  it("public view omits hidden numbers", () => {
    const full: any = { id: "b", slug: "s", plan: "PAID", category: null, location: null, hours: [], media: [], operatingModes: [], languages: [], products: [], contactPhone: "+923001234567", whatsapp: "+923001234567", serviceArea: { kind: "CITY", extras: { extraPhones: [{ label: "x", e164: "+923331112222" }, { label: "y", e164: "+923335556666" }] } } };
    const v: any = toPublicView(full, () => null, undefined, new Set(["+923001234567", "+923331112222"]));
    expect(v.contactPhone).toBeNull();
    expect(v.whatsapp).toBeNull();
    expect(v.serviceArea.extras.extraPhones).toEqual([{ label: "y", e164: "+923335556666" }]);
  });
});

describe("PhoneReportsService", () => {
  let reports: { reporterKeyHash: string; createdAt: Date; number: string }[];
  let hide: any;
  let business: any;
  const audit = { record: jest.fn(), recordInTx: jest.fn() };
  const notifications = { notify: jest.fn() };
  let service: PhoneReportsService;

  beforeEach(() => {
    jest.clearAllMocks();
    reports = [];
    hide = null;
    business = { id: "b1", ownerId: "owner", name: "Shop", status: "LIVE", contactPhone: "+923001234567", whatsapp: null, serviceArea: null };
    const prisma: any = {
      business: { findUnique: jest.fn(async () => business) },
      phoneNumberReport: {
        upsert: jest.fn(async ({ where, create, update }: any) => {
          const k = where.businessId_number_reporterKeyHash;
          const hit = reports.find((r) => r.number === k.number && r.reporterKeyHash === k.reporterKeyHash);
          if (hit) Object.assign(hit, update);
          else reports.push({ reporterKeyHash: create.reporterKeyHash, number: create.number, createdAt: new Date() });
        }),
        findMany: jest.fn(async ({ where }: any) => reports.filter((r) => r.number === where.number)),
      },
      phoneNumberHide: {
        findUnique: jest.fn(async () => hide),
        upsert: jest.fn(async ({ create }: any) => { hide = { ...create, decidedAt: null }; }),
      },
    };
    service = new PhoneReportsService(prisma, audit as any, notifications as any, {} as any, { get: async (_k: string, f: number) => f } as any);
  });

  const send = (ip: string) => service.report("b1", undefined, { ipAddress: ip, userAgent: "ua" }, { numberKey: "PHONE", reason: "SPAM_OR_SCAM" as any });

  it("hides after five distinct guests, notifies the owner and audits", async () => {
    for (const ip of ["1", "2", "3", "4"]) expect((await send(ip)).hidden).toBe(false);
    expect((await send("5")).hidden).toBe(true);
    expect(hide.status).toBe(PhoneHideStatus.HIDDEN_AUTO);
    expect(notifications.notify).toHaveBeenCalledWith("owner", expect.objectContaining({ body: expect.stringContaining("+923001234567") }));
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "PHONE_NUMBER_AUTO_HIDDEN" }));
  });

  it("a repeat reporter counts once", async () => {
    for (let i = 0; i < 8; i++) await send("1");
    expect(reports).toHaveLength(1);
    expect(hide).toBeNull();
  });

  it("never stores the raw ip or user agent", async () => {
    await send("203.0.113.9");
    expect(JSON.stringify(reports)).not.toContain("203.0.113.9");
  });

  it("reports for an old number stop applying once the owner changes it", async () => {
    for (const ip of ["1", "2", "3", "4"]) await send(ip);
    business.contactPhone = "+923009999999"; // the owner edits the number
    expect((await send("5")).hidden).toBe(false); // a fresh number starts at one report
    expect(hide).toBeNull();
    // and the old number is no longer reportable
    await expect(service.report("b1", undefined, { ipAddress: "9" }, { numberKey: "EXTRA:0", reason: "OTHER" as any })).rejects.toThrow("not on this listing");
  });

  it("the owner cannot report their own number", async () => {
    await expect(service.report("b1", { id: "owner", type: "USER" } as any, {}, { numberKey: "PHONE", reason: "OTHER" as any })).rejects.toThrow("own number");
  });
});
