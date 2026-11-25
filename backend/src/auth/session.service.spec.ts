import { UnauthorizedException } from "@nestjs/common";
import { sha256 } from "../common/utils/crypto";
import { SessionService } from "./session.service";

const client = { ipAddress: "1.1.1.1", userAgent: "jest" };

function build() {
  const tx: any = { session: { updateMany: jest.fn(), create: jest.fn().mockResolvedValue({ id: "new" }), update: jest.fn() } };
  const prisma: any = {
    session: { findUnique: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const jwt: any = { signAsync: jest.fn().mockResolvedValue("jwt") };
  const principals: any = { load: jest.fn().mockResolvedValue({ id: "u1", type: "USER", email: "", roles: [], permissions: [] }) };
  const config: any = { get: jest.fn().mockReturnValue({ accessExpiresIn: "15m" }) };
  return { svc: new SessionService(prisma, jwt, principals, config), prisma, tx, jwt, principals };
}

const row = (over: Record<string, unknown> = {}) => ({ id: "old", userId: "u1", adminId: null, familyId: "fam", revokedAt: null, expiresAt: new Date(Date.now() + 1e8), lastUsedAt: new Date(), createdAt: new Date(), ...over });

describe("SessionService.rotate", () => {
  it("revokes the old session and issues a replacement in the same family", async () => {
    const { svc, prisma, tx, jwt } = build();
    prisma.session.findUnique.mockResolvedValue(row());
    tx.session.updateMany.mockResolvedValue({ count: 1 });
    const res = await svc.rotate("refresh-token", "USER", client);
    expect(prisma.session.findUnique.mock.calls[0][0].where.tokenHash).toBe(sha256("refresh-token"));
    expect(tx.session.create.mock.calls[0][0].data.familyId).toBe("fam");
    expect(tx.session.create.mock.calls[0][0].data.tokenHash).not.toBe(sha256("refresh-token"));
    expect(tx.session.update).toHaveBeenCalledWith({ where: { id: "old" }, data: { replacedById: "new" } });
    expect(jwt.signAsync.mock.calls[0][0]).toEqual({ sub: "u1", typ: "user", sid: "new" });
    expect(res.accessToken).toBe("jwt");
    expect(res.refreshToken).toBeTruthy();
  });

  it("revokes the whole family when a revoked token is presented again", async () => {
    const { svc, prisma } = build();
    prisma.session.findUnique.mockResolvedValue(row({ revokedAt: new Date() }));
    await expect(svc.rotate("t", "USER", client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalledWith({ where: { familyId: "fam", revokedAt: null }, data: { revokedAt: expect.any(Date) } });
  });

  it("treats a lost race as reuse", async () => {
    const { svc, prisma, tx } = build();
    prisma.session.findUnique.mockResolvedValue(row());
    tx.session.updateMany.mockResolvedValue({ count: 0 });
    await expect(svc.rotate("t", "USER", client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.updateMany).toHaveBeenCalled();
  });

  it("rejects unknown, expired and wrong-audience tokens", async () => {
    const { svc, prisma } = build();
    prisma.session.findUnique.mockResolvedValue(null);
    await expect(svc.rotate("t", "USER", client)).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.session.findUnique.mockResolvedValue(row({ expiresAt: new Date(Date.now() - 1000) }));
    await expect(svc.rotate("t", "USER", client)).rejects.toBeInstanceOf(UnauthorizedException);
    prisma.session.findUnique.mockResolvedValue(row());
    await expect(svc.rotate("t", "ADMIN", client)).rejects.toBeInstanceOf(UnauthorizedException); // user token on the admin endpoint
  });

  it("ends an admin session after 30 idle minutes", async () => {
    const { svc, prisma } = build();
    prisma.session.findUnique.mockResolvedValue(row({ userId: null, adminId: "a1", lastUsedAt: new Date(Date.now() - 31 * 60_000) }));
    await expect(svc.rotate("t", "ADMIN", client)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("keeps the absolute expiry of an admin session when rotating", async () => {
    const { svc, prisma, tx, principals } = build();
    const expiresAt = new Date(Date.now() + 3_600_000);
    prisma.session.findUnique.mockResolvedValue(row({ userId: null, adminId: "a1", expiresAt }));
    principals.load.mockResolvedValue({ id: "a1", type: "ADMIN", email: "", roles: [], permissions: [] });
    tx.session.updateMany.mockResolvedValue({ count: 1 });
    await svc.rotate("t", "ADMIN", client);
    expect(tx.session.create.mock.calls[0][0].data.expiresAt).toBe(expiresAt);
  });
});
