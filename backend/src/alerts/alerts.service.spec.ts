import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { AlertsService } from "./alerts.service";

const me: Principal = { id: "a1", type: "ADMIN", email: "a@x.test", roles: ["CONTENT_MODERATOR"], permissions: [] };

async function make() {
  const prisma: any = {
    alert: { findFirst: jest.fn(), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    alertRule: { findUnique: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
    review: { count: jest.fn().mockResolvedValue(0) },
    report: { count: jest.fn().mockResolvedValue(0) },
  };
  prisma.$transaction = jest.fn((arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const mod = await Test.createTestingModule({
    providers: [AlertsService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }, { provide: ConfigService, useValue: { get: () => "test" } }],
  }).compile();
  return { svc: mod.get(AlertsService), prisma, audit };
}

const input = { type: "QUEUE_OVER_LIMIT", severity: "WARNING" as const, title: "Queue over 30", description: "31 waiting" };

describe("AlertsService", () => {
  it("raise creates an alert when no OPEN twin exists in the last hour", async () => {
    const { svc, prisma } = await make();
    prisma.alert.findFirst.mockResolvedValue(null);
    prisma.alert.create.mockResolvedValue({ id: "n" });
    await svc.raise(input);
    const where = prisma.alert.findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ type: "QUEUE_OVER_LIMIT", title: "Queue over 30", status: "OPEN" });
    expect(Date.now() - where.createdAt.gte.getTime()).toBeLessThan(3_700_000);
    expect(prisma.alert.create).toHaveBeenCalledTimes(1);
  });

  it("raise is idempotent: an existing OPEN alert is returned and nothing is created", async () => {
    const { svc, prisma } = await make();
    prisma.alert.findFirst.mockResolvedValue({ id: "existing" });
    const out = await svc.raise(input);
    expect(out).toEqual({ id: "existing" });
    expect(prisma.alert.create).not.toHaveBeenCalled();
  });

  it("raise skips a disabled rule and never throws", async () => {
    const { svc, prisma } = await make();
    prisma.alertRule.findUnique.mockResolvedValue({ id: "r", enabled: false });
    expect(await svc.raise({ ...input, ruleKey: "QUEUE_OVER_LIMIT" })).toBeNull();
    prisma.alertRule.findUnique.mockRejectedValue(new Error("db"));
    await expect(svc.raise({ ...input, ruleKey: "QUEUE_OVER_LIMIT" })).resolves.toBeNull();
  });

  it("acknowledge records who and audits once", async () => {
    const { svc, prisma, audit } = await make();
    prisma.alert.findUnique.mockResolvedValue({ id: "al", status: "OPEN", title: "T" });
    prisma.alert.update.mockResolvedValue({ id: "al", status: "ACKNOWLEDGED" });
    await svc.acknowledge(me, "al");
    expect(prisma.alert.update).toHaveBeenCalledWith({ where: { id: "al" }, data: expect.objectContaining({ status: "ACKNOWLEDGED", acknowledgedById: "a1" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ALERT_ACKNOWLEDGED" }));
    prisma.alert.update.mockClear();
    prisma.alert.findUnique.mockResolvedValue({ id: "al", status: "ACKNOWLEDGED" });
    await svc.acknowledge(me, "al");
    expect(prisma.alert.update).not.toHaveBeenCalled();
  });

  it("evaluateRules raises a queue alert when the queue is over the threshold", async () => {
    const { svc, prisma } = await make();
    prisma.alertRule.findMany.mockResolvedValue([{ id: "r", key: "QUEUE_OVER_LIMIT", severity: "WARNING", threshold: { items: 30 }, enabled: true }]);
    prisma.alertRule.findUnique.mockResolvedValue({ id: "r", enabled: true });
    prisma.review.count.mockResolvedValue(25);
    prisma.report.count.mockResolvedValue(10);
    prisma.alert.findFirst.mockResolvedValue(null);
    prisma.alert.create.mockResolvedValue({ id: "n" });
    await svc.evaluateRules();
    expect(prisma.alert.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "QUEUE_OVER_LIMIT", ruleId: "r" }) });
  });
});
