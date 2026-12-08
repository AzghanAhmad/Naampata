import { BadRequestException, HttpException, UnauthorizedException } from "@nestjs/common";
import { UsersService } from "./users.service";

const client = { ipAddress: "1.1.1.1", userAgent: "jest" };
const principal = { id: "u1", type: "USER" as const, email: "a@b.c", roles: ["USER"], permissions: [], sessionId: "s1" };

function build() {
  const tx: any = { user: { update: jest.fn() }, userProfile: { upsert: jest.fn() }, notificationPreference: { upsert: jest.fn() } };
  const prisma: any = {
    user: { findUnique: jest.fn() },
    auditLog: { count: jest.fn().mockResolvedValue(0) },
    country: { findUnique: jest.fn().mockResolvedValue({ code: "PK" }) },
    notificationPreference: { findMany: jest.fn().mockResolvedValue([]) },
    session: { updateMany: jest.fn() },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const passwords: any = { verify: jest.fn() };
  const sessions: any = { revokeAll: jest.fn() };
  const audit: any = { record: jest.fn(), recordInTx: jest.fn() };
  return { svc: new UsersService(prisma, passwords, sessions, audit), prisma, tx, passwords, sessions, audit };
}

const current = { firstName: "Ada", lastName: "Lovelace", countryCode: "GH", phone: null, id: "u1", passwordHash: "H", status: "ACTIVE" };

describe("UsersService", () => {
  it("blocks the 6th name change in 30 days", async () => {
    const { svc, prisma } = build();
    prisma.user.findUnique.mockResolvedValue(current);
    prisma.auditLog.count.mockResolvedValue(5);
    const err = await svc.updateMe(principal, { firstName: "Ana" }, client).catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(429);
  });

  it("allows one country change per 24 hours with the exact message", async () => {
    const { svc, prisma } = build();
    prisma.user.findUnique.mockResolvedValue(current);
    prisma.auditLog.count.mockResolvedValue(1);
    const err = await svc.updateMe(principal, { countryCode: "PK" }, client).catch((e) => e);
    expect(err.getStatus()).toBe(429);
    expect(err.getResponse()).toMatchObject({ code: "COUNTRY_CHANGE_LIMIT", message: "You can change your country once every 24 hours." });
    expect(prisma.auditLog.count.mock.calls[0][0].where.action).toBe("ACCOUNT_COUNTRY_CHANGED");
  });

  it("refuses a country that is not in the list", async () => {
    const { svc, prisma } = build();
    prisma.user.findUnique.mockResolvedValue(current);
    prisma.country.findUnique.mockResolvedValue(null);
    await expect(svc.updateMe(principal, { countryCode: "ZZ" }, client)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("records a name change in the audit log inside the transaction", async () => {
    const { svc, prisma, tx, audit } = build();
    prisma.user.findUnique.mockResolvedValue(current);
    await svc.updateMe(principal, { firstName: "Ana" }, client).catch(() => undefined); // the view read after the write is not mocked
    expect(tx.user.update.mock.calls[0][0].data).toMatchObject({ firstName: "Ana", displayName: "Ana L." });
    expect(audit.recordInTx.mock.calls[0][1].action).toBe("ACCOUNT_NAME_CHANGED");
  });

  it("delete needs the right password, then sets DELETION_PENDING and ends all sessions", async () => {
    const { svc, prisma, tx, passwords, sessions } = build();
    prisma.user.findUnique.mockResolvedValue(current);
    passwords.verify.mockResolvedValue(false);
    await expect(svc.deleteMe(principal, "bad", client)).rejects.toBeInstanceOf(UnauthorizedException);
    passwords.verify.mockResolvedValue(true);
    const res = await svc.deleteMe(principal, "good", client);
    expect(tx.user.update.mock.calls[0][0].data.status).toBe("DELETION_PENDING");
    expect(sessions.revokeAll).toHaveBeenCalledWith({ type: "USER", id: "u1" }, undefined, tx);
    expect(res.recoverUntil).toBeInstanceOf(Date);
  });

  it("security and account notifications cannot be switched off", async () => {
    const { svc } = build();
    await expect(svc.updateNotificationPreferences(principal, { preferences: [{ category: "SECURITY", inApp: false }] })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("lists every category and marks the locked ones", async () => {
    const { svc, prisma } = build();
    prisma.notificationPreference.findMany.mockResolvedValue([{ category: "REVIEWS", inApp: false, email: true }]);
    const rows = await svc.getNotificationPreferences("u1");
    expect(rows.find((r) => r.category === "REVIEWS")).toMatchObject({ inApp: false, locked: false });
    expect(rows.find((r) => r.category === "SECURITY")).toMatchObject({ inApp: true, email: true, locked: true });
  });
});
