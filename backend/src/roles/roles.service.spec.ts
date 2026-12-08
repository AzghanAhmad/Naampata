import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { RolesService } from "./roles.service";

const me: Principal = { id: "a1", type: "ADMIN", email: "a@x.test", roles: ["SUPER_ADMIN"], permissions: [] };

function build() {
  const prisma: any = {
    role: { findUnique: jest.fn(), findFirst: jest.fn(), count: jest.fn().mockResolvedValue(0), create: jest.fn(), update: jest.fn(), findMany: jest.fn() },
    permission: { upsert: jest.fn(), findMany: jest.fn().mockResolvedValue([{ id: "p1" }]) },
    rolePermission: { findMany: jest.fn().mockResolvedValue([{ permission: { key: "user.read" } }]), deleteMany: jest.fn(), createMany: jest.fn() },
    adminUserRole: { findMany: jest.fn().mockResolvedValue([]) },
    session: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
  };
  prisma.$transaction = jest.fn((arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const settings = { get: jest.fn().mockResolvedValue(20) };
  return { prisma, audit, settings };
}

async function make(m = build()) {
  const mod = await Test.createTestingModule({
    providers: [RolesService, { provide: PrismaService, useValue: m.prisma }, { provide: AuditService, useValue: m.audit }, { provide: SettingsService, useValue: m.settings }],
  }).compile();
  return { svc: mod.get(RolesService), ...m };
}

describe("RolesService", () => {
  it("creates a custom role, derives the key and audits", async () => {
    const { svc, prisma, audit } = await make();
    prisma.role.findFirst.mockResolvedValue(null);
    prisma.role.create.mockResolvedValue({ id: "r1", key: "CUSTOM_REGIONAL_MODERATOR", name: "Regional Moderator", description: null });
    const out = await svc.create(me, { name: " Regional Moderator ", permissions: ["review.read"], reason: "Test reason" });
    expect(prisma.role.create).toHaveBeenCalledWith({ data: expect.objectContaining({ key: "CUSTOM_REGIONAL_MODERATOR", isSystem: false, scope: "ADMIN" }) });
    expect(out.id).toBe("r1");
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ROLE_CREATED", roleUsed: "SUPER_ADMIN", actorId: "a1" }));
  });

  it("rejects a CSAM key, an unknown key, a duplicate name and the 20-role limit", async () => {
    const { svc, prisma } = await make();
    await expect(svc.create(me, { name: "X1", permissions: ["csam.view"], reason: "Test reason" })).rejects.toThrow(/CSAM/);
    await expect(svc.create(me, { name: "X2", permissions: ["nope.key"], reason: "Test reason" })).rejects.toThrow(BadRequestException);
    prisma.role.findFirst.mockResolvedValue({ id: "other" });
    await expect(svc.create(me, { name: "Dup", permissions: [], reason: "Test reason" })).rejects.toThrow(ConflictException);
    prisma.role.count.mockResolvedValue(20);
    await expect(svc.create(me, { name: "Too many", permissions: [], reason: "Test reason" })).rejects.toThrow(/at most 20/);
  });

  it("refuses to edit, delete or change permissions of a system role", async () => {
    const { svc, prisma } = await make();
    prisma.role.findUnique.mockResolvedValue({ id: "s", key: "SUPER_ADMIN", name: "Super Admin", scope: "ADMIN", isSystem: true, retiredAt: null });
    await expect(svc.update(me, "s", { name: "New", reason: "Test reason" })).rejects.toThrow(ForbiddenException);
    await expect(svc.remove(me, "s", "Test reason")).rejects.toThrow(ForbiddenException);
    await expect(svc.setPermissions(me, "s", ["user.read"], "Test reason")).rejects.toThrow(ForbiddenException);
  });

  it("refuses to retire a role while an admin holds it and lists the holders", async () => {
    const { svc, prisma } = await make();
    prisma.role.findUnique.mockResolvedValue({ id: "c", key: "CUSTOM_X", name: "X", scope: "ADMIN", isSystem: false, retiredAt: null });
    prisma.adminUserRole.findMany.mockResolvedValue([{ admin: { id: "a2", name: "Sam", email: "sam@x.test" } }]);
    await expect(svc.remove(me, "c", "Test reason")).rejects.toThrow(/Sam/);
    expect(prisma.role.update).not.toHaveBeenCalled();
  });

  it("retires an unheld custom role", async () => {
    const { svc, prisma, audit } = await make();
    prisma.role.findUnique.mockResolvedValue({ id: "c", key: "CUSTOM_X", name: "X", scope: "ADMIN", isSystem: false, retiredAt: null });
    await svc.remove(me, "c", "Test reason");
    expect(prisma.role.update).toHaveBeenCalledWith({ where: { id: "c" }, data: { retiredAt: expect.any(Date) } });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ROLE_RETIRED", reason: "Test reason" }));
  });

  it("replacing permissions ends every holder's sessions and audits old and new", async () => {
    const { svc, prisma, audit } = await make();
    prisma.role.findUnique.mockResolvedValue({ id: "c", key: "CUSTOM_X", name: "X", scope: "ADMIN", isSystem: false, retiredAt: null });
    prisma.adminUserRole.findMany.mockResolvedValue([{ adminId: "h1" }, { adminId: "h2" }]);
    const out = await svc.setPermissions(me, "c", ["review.read"], "Test reason");
    expect(prisma.session.updateMany).toHaveBeenCalledWith({ where: { adminId: { in: ["h1", "h2"] }, revokedAt: null }, data: { revokedAt: expect.any(Date) } });
    expect(prisma.rolePermission.deleteMany).toHaveBeenCalledWith({ where: { roleId: "c" } });
    expect(audit.recordInTx).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: "ROLE_PERMISSIONS_UPDATED", oldValue: { permissions: ["user.read"] }, newValue: { permissions: ["review.read"] }, reason: "Test reason" }),
    );
    expect(out.sessionsEnded).toBe(2);
  });
});
