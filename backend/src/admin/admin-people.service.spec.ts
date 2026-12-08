import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { EmailService } from "../email/email.service";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { AdminPeopleService, LAST_SUPER_MESSAGE, SELF_MESSAGE } from "./admin-people.service";

const me: Principal = { id: "me", type: "ADMIN", email: "me@x.test", roles: ["SUPER_ADMIN"], permissions: [] };

async function make() {
  const prisma: any = {
    adminUser: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn(), findMany: jest.fn(), },
    adminUserRole: { count: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn(), createMany: jest.fn() },
    role: { findMany: jest.fn() },
    session: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    verificationToken: { create: jest.fn(), updateMany: jest.fn() },
  };
  prisma.$transaction = jest.fn((arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const email = { send: jest.fn().mockResolvedValue(true) };
  const settings = { get: jest.fn().mockResolvedValue(3) };
  const config = { get: jest.fn().mockReturnValue({ adminUrl: "http://admin.test" }) };
  const mod = await Test.createTestingModule({
    providers: [
      AdminPeopleService,
      { provide: PrismaService, useValue: prisma },
      { provide: AuditService, useValue: audit },
      { provide: EmailService, useValue: email },
      { provide: SettingsService, useValue: settings },
      { provide: ConfigService, useValue: config },
    ],
  }).compile();
  return { svc: mod.get(AdminPeopleService), prisma, audit, email };
}

const target = (over: object = {}) => ({ id: "t1", email: "t@x.test", name: "T", status: "ACTIVE", passwordHash: "h", twoFactorEnabled: true, ...over });

describe("AdminPeopleService", () => {
  it("refuses to suspend or remove yourself", async () => {
    const { svc } = await make();
    await expect(svc.suspend(me, "me", "Test reason")).rejects.toThrow(SELF_MESSAGE);
    await expect(svc.remove(me, "me", "Test reason")).rejects.toThrow(ForbiddenException);
  });

  it("refuses to remove the last active Super Admin", async () => {
    const { svc, prisma } = await make();
    prisma.adminUser.findUnique.mockResolvedValue(target());
    prisma.adminUserRole.count.mockResolvedValue(1); // target is a super admin
    prisma.adminUser.count.mockResolvedValue(0); // nobody else
    await expect(svc.remove(me, "t1", "Test reason")).rejects.toThrow(LAST_SUPER_MESSAGE);
    expect(prisma.adminUser.update).not.toHaveBeenCalled();
  });

  it("removes a non-last admin, ends sessions and audits", async () => {
    const { svc, prisma, audit } = await make();
    prisma.adminUser.findUnique.mockResolvedValue(target());
    prisma.adminUserRole.count.mockResolvedValue(1);
    prisma.adminUser.count.mockResolvedValue(1);
    const out = await svc.remove(me, "t1", "left the team");
    expect(out.state).toBe("REMOVED");
    expect(prisma.session.updateMany).toHaveBeenCalled();
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ADMIN_REMOVED", reason: "left the team" }));
  });

  it("refuses a fourth active Super Admin when inviting", async () => {
    const { svc, prisma, email } = await make();
    prisma.role.findMany.mockResolvedValue([{ id: "r-super", key: "SUPER_ADMIN", name: "Super Admin", scope: "ADMIN", retiredAt: null }]);
    prisma.adminUser.findUnique.mockResolvedValue(null);
    prisma.adminUser.count.mockResolvedValue(3);
    await expect(svc.create(me, { name: "New", email: "n@x.test", roleIds: ["r-super"], reason: "Test reason" })).rejects.toThrow(BadRequestException);
    expect(email.send).not.toHaveBeenCalled();
  });

  it("invites an admin: INVITED account, 24h token, email link, audit", async () => {
    const { svc, prisma, audit, email } = await make();
    prisma.role.findMany.mockResolvedValue([{ id: "r1", key: "SUPPORT_AGENT", name: "Support Agent", scope: "ADMIN", retiredAt: null }]);
    prisma.adminUser.findUnique.mockResolvedValue(null);
    prisma.adminUser.create.mockResolvedValue({ id: "n1", name: "New", email: "n@x.test", status: "INVITED", twoFactorEnabled: false, mustResetPassword: false, lastLoginAt: null, createdAt: new Date(), roles: [] });
    await svc.create(me, { name: "New", email: "N@X.test", roleIds: ["r1"], reason: "Test reason" });
    expect(prisma.adminUser.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ email: "n@x.test", status: "INVITED" }) }));
    const tok = prisma.verificationToken.create.mock.calls[0][0].data;
    expect(tok.purpose).toBe("ADMIN_INVITE");
    expect(tok.expiresAt.getTime() - Date.now()).toBeGreaterThan(23.9 * 3_600_000);
    expect(email.send.mock.calls[0][0].text).toContain("http://admin.test/invite/");
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ADMIN_INVITED", reason: "Test reason" }));
  });

  it("resets 2FA, clearing the secret and ending sessions", async () => {
    const { svc, prisma, audit } = await make();
    prisma.adminUser.findUnique.mockResolvedValue(target());
    await svc.reset2fa(me, "t1", "Lost phone");
    expect(prisma.adminUser.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { twoFactorSecret: null, twoFactorEnabled: false, recoveryCodeHash: null } });
    expect(prisma.session.updateMany).toHaveBeenCalled();
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "ADMIN_2FA_RESET" }));
  });
});
