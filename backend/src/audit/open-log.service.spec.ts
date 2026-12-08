import { AuditService, ITEM_TYPES } from "./audit.service";
import { OpenLogService } from "./open-log.service";

const admin = { id: "a1", type: "ADMIN" as const, roles: ["CONTENT_MODERATOR"] };
const client = { ipAddress: "10.0.0.1", userAgent: "jest" };

function make(recent: unknown = null) {
  const prisma: any = { auditLog: { findFirst: jest.fn().mockResolvedValue(recent) } };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  return { svc: new OpenLogService(prisma, audit as unknown as AuditService), prisma, audit };
}

describe("OpenLogService (investigation access, Rulebook 3.2.4)", () => {
  it("writes an ACCOUNT_OPENED row with actor, target, ip and role", async () => {
    const { svc, audit } = make();
    expect(await svc.logOpen(admin, "ACCOUNT_OPENED", "User", "u1", client)).toBe(true);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ actorId: "a1", actorType: "ADMIN", roleUsed: "CONTENT_MODERATOR", action: "ACCOUNT_OPENED", resourceType: "User", resourceId: "u1", ipAddress: "10.0.0.1" }));
  });

  it("collapses a repeat open of the same target by the same admin within 60 seconds", async () => {
    const { svc, audit, prisma } = make({ id: "row" });
    expect(await svc.logOpen(admin, "LISTING_OPENED", "Business", "b1", client)).toBe(false);
    expect(audit.record).not.toHaveBeenCalled();
    const where = prisma.auditLog.findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ actorId: "a1", action: "LISTING_OPENED", resourceId: "b1" });
    const age = Date.now() - where.createdAt.gte.getTime();
    expect(age).toBeGreaterThanOrEqual(59_000);
    expect(age).toBeLessThan(62_000);
  });

  it("logs ITEM_OPENED for an item and never for an app user", async () => {
    const { svc, audit } = make();
    await svc.logOpen(admin, "ITEM_OPENED", "Item", "i1", client, { metadata: { kind: "OFFER" } });
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(await svc.logOpen({ id: "u", type: "USER", roles: [] }, "ITEM_OPENED", "Item", "i1", client)).toBe(false);
    expect(await svc.logOpen(undefined, "ITEM_OPENED", "Item", "i1", client)).toBe(false);
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it("keeps every CHAT_OPENED row, with its reason", async () => {
    const { svc, audit, prisma } = make({ id: "row" });
    expect(await svc.logOpen(admin, "CHAT_OPENED", "ChatThread", "t1", client, { reason: "Report check" })).toBe(true);
    expect(prisma.auditLog.findFirst).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ reason: "Report check" }));
  });
});

describe("AuditService labels", () => {
  it("resolves an item row stored as Listing to the kind of the item, with the admin name", async () => {
    const prisma: any = {
      adminUser: { findMany: jest.fn().mockResolvedValue([{ id: "a1", name: "Sara Khan" }]) },
      listing: { findMany: jest.fn().mockResolvedValue([{ id: "i1", kind: "OFFER" }]) },
    };
    const svc = new AuditService(prisma);
    const out = await svc.withLabels([
      { actorId: "a1", actorType: "ADMIN" as const, resourceType: "Listing", resourceId: "i1" },
      { actorId: "a1", actorType: "ADMIN" as const, resourceType: "Business", resourceId: "b1" },
    ]);
    expect(out[0]).toMatchObject({ actorName: "Sara Khan", resourceLabel: "Offer" });
    expect(out[1].resourceLabel).toBe("Business listing");
    expect(ITEM_TYPES).toEqual(["Item", "Listing"]);
  });
});
