import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AuditService } from "../audit/audit.service";
import type { Principal } from "../common/interfaces/principal";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "./settings.service";

const me: Principal = { id: "a1", type: "ADMIN", email: "a@x.test", roles: ["SUPER_ADMIN"], permissions: [] };

async function make() {
  const prisma: any = {
    platformSetting: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    settingVersion: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
  };
  prisma.$transaction = jest.fn((arg: any) => (typeof arg === "function" ? arg(prisma) : Promise.all(arg)));
  const audit = { recordInTx: jest.fn() };
  const mod = await Test.createTestingModule({ providers: [SettingsService, { provide: PrismaService, useValue: prisma }, { provide: AuditService, useValue: audit }] }).compile();
  return { svc: mod.get(SettingsService), prisma, audit };
}

describe("SettingsService", () => {
  it("get falls back to the registry value, then the fallback", async () => {
    const { svc, prisma } = await make();
    prisma.platformSetting.findUnique.mockResolvedValue(null);
    expect(await svc.get("ADMIN_SUPER_MAX", 99)).toBe(3);
    expect(await svc.get("NOT_A_SETTING", 7)).toBe(7);
    prisma.platformSetting.findUnique.mockRejectedValue(new Error("db"));
    expect(await svc.get("ADMIN_ROLES_MAX", 1)).toBe(20);
  });

  it("saving creates version n+1 with a version row and audits old and new", async () => {
    const { svc, prisma, audit } = await make();
    prisma.platformSetting.findUnique.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", value: 5, version: 2, unit: "attempts", updatedAt: new Date() });
    prisma.platformSetting.update.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", value: 8, version: 3, unit: "attempts", updatedAt: new Date() });
    const out = await svc.update(me, "ADMIN_LOCK_ATTEMPTS", 8, { reason: "tune" });
    expect(prisma.platformSetting.update).toHaveBeenCalledWith({ where: { key: "ADMIN_LOCK_ATTEMPTS" }, data: { value: 8, version: 3 } });
    expect(prisma.settingVersion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ key: "ADMIN_LOCK_ATTEMPTS", version: 3, value: 8, changedById: "a1" }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(
      prisma,
      expect.objectContaining({ action: "SETTING_UPDATED", oldValue: { value: 5, version: 2 }, newValue: { value: 8, version: 3 } }),
    );
    expect((out as { version: number }).version).toBe(3);
  });

  it("the first save of an untouched setting records the launch value as version 1", async () => {
    const { svc, prisma } = await make();
    prisma.platformSetting.findUnique.mockResolvedValue(null);
    prisma.platformSetting.create.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", value: 5, version: 1 });
    prisma.platformSetting.update.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", value: 6, version: 2, unit: null, updatedAt: new Date() });
    await svc.update(me, "ADMIN_LOCK_ATTEMPTS", 6, {});
    expect(prisma.settingVersion.create).toHaveBeenCalledTimes(2);
    expect(prisma.platformSetting.update).toHaveBeenCalledWith({ where: { key: "ADMIN_LOCK_ATTEMPTS" }, data: { value: 6, version: 2 } });
  });

  it("preview returns old and new without writing; bad values and unknown keys are refused", async () => {
    const { svc, prisma } = await make();
    prisma.platformSetting.findUnique.mockResolvedValue({ value: 5, version: 1 });
    const out = await svc.update(me, "ADMIN_LOCK_ATTEMPTS", 9, { preview: true });
    expect(out).toEqual({ key: "ADMIN_LOCK_ATTEMPTS", oldValue: 5, newValue: 9, affectedItems: 0, preview: true });
    expect(prisma.platformSetting.update).not.toHaveBeenCalled();
    await expect(svc.update(me, "ADMIN_LOCK_ATTEMPTS", "ten", {})).rejects.toThrow(BadRequestException);
    await expect(svc.update(me, "ADMIN_LOCK_ATTEMPTS", 0, {})).rejects.toThrow(/at least/);
    await expect(svc.update(me, "NOPE", 1, {})).rejects.toThrow(NotFoundException);
    await expect(svc.update(me, "SUPPORT_TOPICS", [], {})).rejects.toThrow(BadRequestException);
  });

  it("restore saves the old value as the next version and never rewinds", async () => {
    const { svc, prisma, audit } = await make();
    prisma.settingVersion.findUnique.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", version: 1, value: 5 });
    prisma.platformSetting.findUnique.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", value: 9, version: 2 });
    prisma.platformSetting.update.mockResolvedValue({ key: "ADMIN_LOCK_ATTEMPTS", value: 5, version: 3, unit: null, updatedAt: new Date() });
    await svc.restore(me, "ADMIN_LOCK_ATTEMPTS", 1, undefined);
    expect(prisma.platformSetting.update).toHaveBeenCalledWith({ where: { key: "ADMIN_LOCK_ATTEMPTS" }, data: { value: 5, version: 3 } });
    expect(prisma.settingVersion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ version: 3, value: 5 }) });
    expect(audit.recordInTx).toHaveBeenCalledWith(prisma, expect.objectContaining({ action: "SETTING_RESTORED", metadata: { restoredFrom: 1 } }));
    prisma.settingVersion.findUnique.mockResolvedValue(null);
    await expect(svc.restore(me, "ADMIN_LOCK_ATTEMPTS", 42, undefined)).rejects.toThrow(NotFoundException);
  });
});
