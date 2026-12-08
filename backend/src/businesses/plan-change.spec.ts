import { ForbiddenException } from "@nestjs/common";
import { validate } from "class-validator";
import { plainToInstance } from "class-transformer";
import { AuditService } from "../audit/audit.service";
import { AnalyticsService } from "../analytics/analytics.service";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { BusinessAccessService } from "./business-access.service";
import { BusinessesService } from "./businesses.service";
import { ApproveDto } from "./dto/misc.dto";

const owner: Principal = { id: "u1", type: "USER", email: "o@x.test", roles: ["USER"], permissions: [] };

function make(plan: "FREE" | "PAID" = "FREE") {
  const prisma: any = { business: { update: jest.fn() }, storePurchase: { findUnique: jest.fn() } };
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const audit = { recordInTx: jest.fn() };
  const access = { requireOwner: jest.fn().mockResolvedValue({ id: "b1", status: "LIVE", plan }) };
  const svc = new BusinessesService(prisma as unknown as PrismaService, access as unknown as BusinessAccessService, audit as unknown as AuditService, { track: jest.fn() } as unknown as AnalyticsService);
  return { svc, prisma, audit };
}

describe("changePlan with ALLOW_FREE_PLAN_SWITCH", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it("allows Free to Paid while the switch is on and records the plan source TEST_SWITCH", async () => {
    process.env.ALLOW_FREE_PLAN_SWITCH = "true";
    const { svc, prisma, audit } = make("FREE");
    await expect(svc.changePlan("b1", owner, "PAID" as never)).resolves.toMatchObject({ plan: "PAID", changed: true });
    expect(prisma.business.update).toHaveBeenCalledWith({ where: { id: "b1" }, data: expect.objectContaining({ plan: "PAID", planSource: "TEST_SWITCH" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "BUSINESS_PLAN_CHANGED" }));
  });

  it("refuses Free to Paid in production unless the switch is set to true", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.ALLOW_FREE_PLAN_SWITCH;
    const { svc, prisma } = make("FREE");
    await expect(svc.changePlan("b1", owner, "PAID" as never)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.business.update).not.toHaveBeenCalled();
  });

  it("always allows going back to Free, and clears the plan source", async () => {
    process.env.ALLOW_FREE_PLAN_SWITCH = "false";
    const { svc, prisma } = make("PAID");
    await expect(svc.changePlan("b1", owner, "FREE" as never)).resolves.toMatchObject({ plan: "FREE", changed: true });
    expect(prisma.business.update).toHaveBeenCalledWith({ where: { id: "b1" }, data: expect.objectContaining({ plan: "FREE", planSource: null }) });
  });

  it("the store hook sets Paid with source STORE and the purchase id, and refuses an unverified purchase", async () => {
    const { svc, prisma } = make("FREE");
    prisma.storePurchase.findUnique.mockResolvedValue({ id: "p1", status: "VERIFIED", businessId: "b1", store: "APPLE" });
    await svc.applyVerifiedPurchase("p1");
    expect(prisma.business.update).toHaveBeenCalledWith({ where: { id: "b1" }, data: { plan: "PAID", planSource: "STORE", planSourceRef: "p1" } });
    prisma.storePurchase.findUnique.mockResolvedValue({ id: "p2", status: "PENDING", businessId: "b1", store: "APPLE" });
    await expect(svc.applyVerifiedPurchase("p2")).rejects.toThrow();
  });
});

describe("approve needs a reason (AP 4.4)", () => {
  it("rejects an empty or too short reason and accepts three characters", async () => {
    expect((await validate(plainToInstance(ApproveDto, {}))).length).toBeGreaterThan(0);
    expect((await validate(plainToInstance(ApproveDto, { reason: "ok" }))).length).toBeGreaterThan(0);
    expect(await validate(plainToInstance(ApproveDto, { reason: "Checked the photos" }))).toHaveLength(0);
  });
});
