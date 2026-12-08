import { ListingKind, ListingStatus } from "@prisma/client";
import { ListingLifecycleService, effectiveStatus, withEffectiveStatus } from "./listing-lifecycle.service";
import { itemZone, withZone } from "./listing-timezone";

describe("effectiveStatus (compute-on-read)", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  it("shows Ended for a Live or Scheduled post past its end time", () => {
    expect(effectiveStatus({ status: ListingStatus.LIVE, endsAt: new Date("2026-12-07T10:00:00Z") }, now)).toBe(ListingStatus.ENDED);
    expect(effectiveStatus({ status: ListingStatus.SCHEDULED, endsAt: new Date("2026-12-08T10:00:00Z") }, now)).toBe(ListingStatus.ENDED);
  });
  it("leaves other posts alone", () => {
    expect(effectiveStatus({ status: ListingStatus.LIVE, endsAt: new Date("2026-12-09T10:00:00Z") }, now)).toBe(ListingStatus.LIVE);
    expect(effectiveStatus({ status: ListingStatus.LIVE, endsAt: null }, now)).toBe(ListingStatus.LIVE);
    expect(effectiveStatus({ status: ListingStatus.REMOVED, endsAt: new Date("2026-01-01") }, now)).toBe(ListingStatus.REMOVED);
    expect(withEffectiveStatus({ status: ListingStatus.LIVE, endsAt: new Date("2026-01-01") }, now).status).toBe(ListingStatus.ENDED);
  });
});

describe("ListingLifecycleService", () => {
  const now = new Date("2026-12-08T10:00:00Z");
  let prisma: any;
  const audit = { record: jest.fn() };
  const notifications = { notify: jest.fn() };
  let service: ListingLifecycleService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = { listing: { findMany: jest.fn(), updateMany: jest.fn(), update: jest.fn() }, city: { findMany: jest.fn().mockResolvedValue([]) } };
    service = new ListingLifecycleService(prisma, audit as any, notifications as any);
  });

  it("moves a Live post past its end to Ended, writes a system audit row and tells the owner", async () => {
    prisma.listing.findMany.mockResolvedValue([{ id: "l1", title: "this is for test", status: ListingStatus.LIVE, endsAt: new Date("2026-12-07T10:00:00Z"), business: { ownerId: "o1" } }]);
    prisma.listing.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const res = await service.runOnce(now);
    expect(res.ended).toBe(1);
    expect(prisma.listing.updateMany).toHaveBeenCalledWith({ where: { id: "l1", status: ListingStatus.LIVE }, data: { status: ListingStatus.ENDED } });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ actorType: "SYSTEM", action: "LISTING_ENDED", resourceId: "l1" }));
    expect(notifications.notify).toHaveBeenCalledWith("o1", expect.objectContaining({ category: "LISTINGS" }));
  });

  it("does nothing twice: when another instance already moved the row, no audit and no notification", async () => {
    prisma.listing.findMany.mockResolvedValue([{ id: "l1", title: "x", status: ListingStatus.LIVE, endsAt: new Date("2026-12-07T10:00:00Z"), business: { ownerId: "o1" } }]);
    prisma.listing.updateMany.mockResolvedValue({ count: 0 });
    const res = await service.runOnce(now);
    expect(res).toEqual({ started: 0, ended: 0 });
    expect(audit.record).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("corrects a stored time zone to the listing city zone and leaves correct ones alone", async () => {
    const city = { city: { timeZone: "Asia/Karachi" } };
    prisma.listing.findMany
      .mockResolvedValueOnce([
        { id: "a", kind: ListingKind.OFFER, details: { timezone: "Asia/Calcutta" }, business: { location: city } },
        { id: "b", kind: ListingKind.OFFER, details: { timezone: "Asia/Karachi" }, business: { location: city } },
      ])
      .mockResolvedValueOnce([]);
    const res = await service.backfillTimeZones();
    expect(res).toEqual({ checked: 2, fixed: 1 });
    expect(prisma.listing.update).toHaveBeenCalledTimes(1);
    expect(prisma.listing.update).toHaveBeenCalledWith({ where: { id: "a" }, data: { details: { timezone: "Asia/Karachi" } } });
  });
});

describe("time zone forcing", () => {
  it("an offer always takes the listing zone, whatever the client sent", () => {
    const zone = itemZone(ListingKind.OFFER, { timezone: "Asia/Calcutta" }, "Asia/Karachi", null);
    expect(zone).toBe("Asia/Karachi");
    expect(withZone({ timezone: "Asia/Calcutta", values: { a: 1 } }, zone)).toEqual({ timezone: "Asia/Karachi", values: { a: 1 } });
  });
  it("an event at a venue somewhere else takes the venue city zone", () => {
    expect(itemZone(ListingKind.EVENT, { venue: { source: "ELSEWHERE", cityId: "c9" } }, "Asia/Karachi", "Europe/London")).toBe("Europe/London");
    expect(itemZone(ListingKind.EVENT, { venue: { source: "LISTING_ADDRESS" } }, "Asia/Karachi", "Europe/London")).toBe("Asia/Karachi");
  });
  it("leaves details unchanged when no zone is known", () => {
    expect(withZone({ timezone: "X" }, null)).toEqual({ timezone: "X" });
  });
});
