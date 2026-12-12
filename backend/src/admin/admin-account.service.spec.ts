import { NotFoundException } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { AdminAccountService } from "./admin-account.service";
import { ladderPosition } from "./ladder";

const me: Principal = { id: "a1", type: "ADMIN", email: "a@x.test", roles: ["CONTENT_MODERATOR"], permissions: [] };

function make(over: Record<string, any> = {}) {
  const user = { id: "u1", email: "p@x.test", createdAt: new Date("2026-01-01"), emailVerifiedAt: new Date(), googleLinkedAt: new Date(), appleLinkedAt: null, referredByCode: "AFF1", business: { id: "b1", plan: "PAID", planSource: "TEST_SWITCH", planSourceRef: null } };
  const prisma: any = {
    user: { findUnique: jest.fn().mockResolvedValue(user), findMany: jest.fn().mockResolvedValue([]) },
    violation: { findMany: jest.fn().mockResolvedValue([{ id: "v1", kind: "WARNING", reason: "Spam", createdAt: new Date(), confirmedAt: null, reportId: "r1", targetType: "LISTING", targetId: "l1" }]) },
    appeal: { findMany: jest.fn().mockResolvedValue([{ id: "ap1", status: "SUBMITTED" }]) },
    affiliate: { findUnique: jest.fn().mockResolvedValue({ id: "af1", code: "MINE", status: "ACTIVE" }) },
    loginAttempt: { count: jest.fn().mockResolvedValue(7) },
    consumerRequest: { count: jest.fn().mockResolvedValue(2) },
    review: { count: jest.fn().mockResolvedValue(3) },
    chatThread: { count: jest.fn().mockResolvedValue(1), findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    chatMessage: { findMany: jest.fn().mockResolvedValue([{ id: "m1", body: "hi", fromBusiness: false, createdAt: new Date() }]) },
    report: { count: jest.fn().mockResolvedValue(0) },
    listingView: { count: jest.fn().mockResolvedValue(42) },
    storePurchase: { findMany: jest.fn().mockResolvedValue([]) },
    adminUser: { findUnique: jest.fn().mockResolvedValue({ name: "Sara Khan" }) },
    adminNote: { create: jest.fn().mockResolvedValue({ id: "n1" }), findMany: jest.fn().mockResolvedValue([]) },
    auditLog: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    ...over,
  };
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const audit: any = {
    record: jest.fn().mockResolvedValue(undefined),
    recordInTx: jest.fn(),
    withLabels: jest.fn(async (rows: any[]) => rows.map((r) => ({ ...r, actorName: "Sara Khan", resourceLabel: r.resourceType }))),
  };
  return { svc: new AdminAccountService(prisma, audit as AuditService), prisma, audit };
}

describe("AdminAccountService", () => {
  it("builds the account detail blocks: trust, ladder, violations with links, appeals, totals, linked, affiliate, plan source", async () => {
    const { svc } = make();
    const x = await svc.extras("u1");
    expect(x.trustScore).toBeGreaterThanOrEqual(0);
    expect(x.ladder).toMatchObject({ step: 1, label: "Warning 1" });
    expect(x.violations[0]).toMatchObject({ href: "/items/l1", reportId: "r1" });
    expect(x.appeals[0].href).toBe("/queues/appeals/ap1");
    expect(x.analytics).toMatchObject({ logins: 7, requestsPosted: 2, reviewsWritten: 3, chatsStarted: 1, listingViews: 42 });
    expect(x.linked).toEqual({ google: true, apple: false });
    expect(x.affiliate).toMatchObject({ href: "/affiliates/af1", code: "MINE" });
    expect(x.referredByCode).toBe("AFF1");
    expect(x.plan).toMatchObject({ plan: "PAID", label: "Test switch (set by the owner without a store purchase; not a real purchase)" });
  });

  it("returns an empty purchase log and has no method that changes a plan", async () => {
    const { svc } = make();
    expect(await svc.purchases("u1")).toEqual([]);
    expect(Object.getOwnPropertyNames(AdminAccountService.prototype).filter((n) => /plan/i.test(n))).toEqual([]);
  });

  it("adds a note with author name and time, and audit logs the add with a reason", async () => {
    const { svc, prisma, audit } = make();
    await svc.addNote(me, "u1", "Called the owner, all fine", { ipAddress: "1.1.1.1", userAgent: "t" });
    expect(prisma.adminNote.create).toHaveBeenCalledWith({ data: expect.objectContaining({ authorName: "Sara Khan", authorId: "a1", body: "Called the owner, all fine" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ACCOUNT_NOTE_ADDED", reason: "Called the owner, all fine" }));
  });

  it("opening a chat is logged as CHAT_OPENED with the reason before the messages are returned", async () => {
    const { svc, prisma, audit } = make();
    prisma.chatThread.findUnique.mockResolvedValue({ id: "t1", userId: "u1", businessId: "bx" });
    const out = await svc.openChat(me, "u1", "t1", "Reported for abuse", { ipAddress: "1.1.1.1", userAgent: "t" });
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CHAT_OPENED", resourceId: "t1", reason: "Reported for abuse", actorId: "a1" }));
    expect(out.messages).toHaveLength(1);
  });

  it("refuses a thread that does not belong to the account, and logs nothing", async () => {
    const { svc, prisma, audit } = make();
    prisma.chatThread.findUnique.mockResolvedValue({ id: "t9", userId: "other", businessId: "other" });
    await expect(svc.openChat(me, "u1", "t9", "check", undefined)).rejects.toBeInstanceOf(NotFoundException);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("History shows the admin name, action, reason and old to new values", async () => {
    const row = { id: "r", createdAt: new Date(), actorType: "ADMIN", actorId: "a1", resourceType: "User", resourceId: "u1", action: "USER_SUSPENDED", reason: "Spam", note: null, oldValue: { status: "ACTIVE" }, newValue: { status: "SUSPENDED" } };
    const { svc } = make({ auditLog: { findMany: jest.fn().mockResolvedValue([row]), count: jest.fn().mockResolvedValue(1) } });
    const out = await svc.history("u1", { page: 1, limit: 15, sortOrder: "desc" } as any);
    expect(out.data[0]).toMatchObject({ actorName: "Sara Khan", action: "USER_SUSPENDED", reason: "Spam", oldValue: { status: "ACTIVE" }, newValue: { status: "SUSPENDED" } });
  });
});

describe("ladderPosition", () => {
  it("steps up with each violation and stops at Ban review", () => {
    expect(ladderPosition(0).label).toBe("Clean");
    expect(ladderPosition(3).label).toBe("Final warning");
    expect(ladderPosition(9).label).toBe("Ban review");
  });
});
