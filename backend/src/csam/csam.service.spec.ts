import { BadRequestException, ConflictException } from "@nestjs/common";
import { CsamService } from "./csam.service";
import { RolesBootstrapService } from "../roles/roles-bootstrap.service";
import { ROLE_DEFINITIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";

const admin: Principal = { id: "a1", type: "ADMIN", email: "a@b.c", roles: ["CSAM_REVIEWER"], permissions: ["csam.review"] };

describe("CsamService", () => {
  let prisma: Record<string, any>;
  const audit = { record: jest.fn(), recordInTx: jest.fn() };
  let service: CsamService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = {
      csamCase: { findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), upsert: jest.fn() },
      listing: { findUnique: jest.fn(), updateMany: jest.fn() },
      business: { findUnique: jest.fn() },
    };
    prisma.$transaction = jest.fn(async (fn: (t: unknown) => unknown) => fn(prisma));
    service = new CsamService(prisma as never, audit as never);
  });

  it("opens a case for a child-safety report on a listing", async () => {
    prisma.listing.findUnique.mockResolvedValue({ id: "l1", businessId: "b1", media: [{ url: "u" }] });
    await service.createFromReport({ id: "r1", targetType: "LISTING", targetId: "l1" });
    expect(prisma.csamCase.upsert.mock.calls[0][0].create).toMatchObject({ source: "REPORT", reportId: "r1", listingId: "l1", businessId: "b1", imageUrl: "u" });
  });

  it("never lets a failure lose the report", async () => {
    prisma.csamCase.upsert.mockRejectedValue(new Error("db"));
    await expect(service.createFromReport({ id: "r1", targetType: "USER", targetId: "x" })).resolves.toBeUndefined();
  });

  it("audits every list opening and hides image addresses", async () => {
    prisma.csamCase.findMany.mockResolvedValue([{ id: "c1", imageUrl: "secret" }]);
    const rows = await service.list(admin, undefined);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CSAM_QUEUE_OPENED" }));
    expect(rows[0]).toEqual({ id: "c1", hasImage: true });
  });

  it("audits a reveal", async () => {
    prisma.csamCase.findUnique.mockResolvedValue({ id: "c1", imageUrl: "x" });
    await service.reveal(admin, "c1");
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: "CSAM_IMAGE_VIEWED", resourceId: "c1" }));
  });

  it("requires an escalation note to confirm and refuses a decided case", async () => {
    prisma.csamCase.findUnique.mockResolvedValue({ id: "c1", status: "OPEN", listingId: null });
    await expect(service.decide(admin, "c1", "CONFIRM", "Matches a known hash", " ", undefined)).rejects.toBeInstanceOf(BadRequestException);
    prisma.csamCase.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.decide(admin, "c1", "CLEAR", "Not CSAM: false match", undefined, undefined)).rejects.toBeInstanceOf(ConflictException);
  });

  it("clears a case and audits it", async () => {
    prisma.csamCase.findUnique.mockResolvedValue({ id: "c1", status: "OPEN", listingId: null });
    const res = await service.decide(admin, "c1", "CLEAR", "Not CSAM: false match", undefined, undefined);
    expect(res.status).toBe("CLEARED");
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "CSAM_CLEARED" }));
  });
});

describe("built-in roles", () => {
  it("define CSAM Reviewer with only csam.review, and keep the key off every other role", () => {
    const csam = ROLE_DEFINITIONS.find((r) => r.key === "CSAM_REVIEWER");
    expect(csam?.permissions).toEqual(["csam.review"]);
    expect(ROLE_DEFINITIONS.filter((r) => r.key !== "CSAM_REVIEWER").some((r) => r.permissions.includes("csam.review" as never))).toBe(false);
    expect(ROLE_DEFINITIONS.find((r) => r.key === "AFFILIATE_MANAGER")?.permissions).toEqual(["affiliate.read", "affiliate.manage", "affiliate.payout"]);
  });

  it("bootstrap creates only missing roles", async () => {
    const prisma = {
      permission: { upsert: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      role: { findUnique: jest.fn(async ({ where }: { where: { key: string } }) => (where.key === "CSAM_REVIEWER" || where.key === "AFFILIATE_MANAGER" ? null : { id: "x" })), create: jest.fn().mockResolvedValue({ id: "n" }) },
      rolePermission: { createMany: jest.fn() },
    };
    const created = await new RolesBootstrapService(prisma as never).ensure();
    expect(created).toEqual(["CSAM_REVIEWER", "AFFILIATE_MANAGER"]);
    expect(prisma.role.create).toHaveBeenCalledTimes(2);
  });
});
