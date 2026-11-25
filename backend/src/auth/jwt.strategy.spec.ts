import { UnauthorizedException } from "@nestjs/common";
import { JwtStrategy } from "./jwt.strategy";
import { PrincipalService } from "./principal.service";

const config: any = { get: jest.fn().mockReturnValue({ accessSecret: "secret" }) };
const live = { userId: "u1", adminId: null, revokedAt: null, expiresAt: new Date(Date.now() + 1e7), lastUsedAt: new Date() };

describe("PrincipalService", () => {
  it("builds an admin principal from roles and role permissions, skipping retired roles", async () => {
    const prisma: any = {
      adminUser: {
        findUnique: jest.fn().mockResolvedValue({
          id: "a1",
          email: "a@x.y",
          status: "ACTIVE",
          roles: [
            { role: { key: "SUPPORT_AGENT", retiredAt: null, permissions: [{ permission: { key: "support.read" } }, { permission: { key: "user.read" } }] } },
            { role: { key: "OLD", retiredAt: new Date(), permissions: [{ permission: { key: "audit.read" } }] } },
          ],
        }),
      },
    };
    const p = await new PrincipalService(prisma).load("ADMIN", "a1", "s1");
    expect(p).toMatchObject({ id: "a1", type: "ADMIN", roles: ["SUPPORT_AGENT"], permissions: ["support.read", "user.read"], sessionId: "s1" });
  });

  it("refuses non-active admins and suspended users", async () => {
    const prisma: any = { adminUser: { findUnique: jest.fn().mockResolvedValue({ id: "a", email: "", status: "LOCKED", roles: [] }) }, user: { findUnique: jest.fn().mockResolvedValue({ id: "u", email: "", status: "SUSPENDED", roles: [], business: null, memberships: [] }) } };
    const svc = new PrincipalService(prisma);
    expect(await svc.load("ADMIN", "a")).toBeNull();
    expect(await svc.load("USER", "u")).toBeNull();
  });

  it("includes businessId for app users", async () => {
    const prisma: any = { user: { findUnique: jest.fn().mockResolvedValue({ id: "u", email: "u@x.y", status: "ACTIVE", roles: [{ role: { key: "USER", retiredAt: null, permissions: [] } }], business: { id: "b1" }, memberships: [] }) } };
    expect(await new PrincipalService(prisma).load("USER", "u")).toMatchObject({ roles: ["USER"], businessId: "b1" });
  });
});

describe("JwtStrategy.validate", () => {
  it("returns the fresh principal for a live session", async () => {
    const prisma: any = { session: { findUnique: jest.fn().mockResolvedValue(live), update: jest.fn() } };
    const principals: any = { load: jest.fn().mockResolvedValue({ id: "u1", type: "USER", email: "", roles: ["USER"], permissions: [] }) };
    const res = await new JwtStrategy(config, prisma, principals).validate({ sub: "u1", typ: "user", sid: "s1" });
    expect(res.roles).toEqual(["USER"]);
    expect(principals.load).toHaveBeenCalledWith("USER", "u1", "s1");
  });

  it("rejects a revoked session, a session of someone else, and an account no longer allowed", async () => {
    const prisma: any = { session: { findUnique: jest.fn(), update: jest.fn() } };
    const principals: any = { load: jest.fn().mockResolvedValue(null) };
    const strat = new JwtStrategy(config, prisma, principals);
    prisma.session.findUnique.mockResolvedValue({ ...live, revokedAt: new Date() });
    await expect(strat.validate({ sub: "u1", typ: "user", sid: "s1" })).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.session.findUnique.mockResolvedValue(live);
    await expect(strat.validate({ sub: "other", typ: "user", sid: "s1" })).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(strat.validate({ sub: "u1", typ: "user", sid: "s1" })).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(strat.validate({ sub: "u1", typ: "admin", sid: "s1" })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
