import { authenticator } from "otplib";
import { HttpException, UnauthorizedException } from "@nestjs/common";
import { sha256 } from "../common/utils/crypto";
import { AdminAuthService } from "./admin-auth.service";

const client = { ipAddress: "9.9.9.9", userAgent: "jest" };
const SECRET = authenticator.generateSecret();

const adminRow = (over: Record<string, unknown> = {}) => ({
  id: "a1",
  email: "root@naampata.test",
  name: "Root",
  passwordHash: "H",
  status: "ACTIVE",
  twoFactorSecret: SECRET,
  twoFactorEnabled: true,
  recoveryCodeHash: null,
  mustResetPassword: false,
  lastLoginAt: null,
  failedLoginCount: 0,
  lockedUntil: null,
  createdAt: new Date(),
  ...over,
});

function build(require2fa = true) {
  const tx: any = { adminUser: { update: jest.fn() }, loginAttempt: { create: jest.fn() } };
  const prisma: any = {
    adminUser: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
    loginAttempt: { create: jest.fn(), findFirst: jest.fn().mockResolvedValue(null), count: jest.fn().mockResolvedValue(1) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const passwords: any = { verify: jest.fn(), verifyDummy: jest.fn(), hash: jest.fn().mockResolvedValue("NEWHASH") };
  const sessions: any = { issue: jest.fn().mockResolvedValue({ accessToken: "a", refreshToken: "r", expiresIn: 900, sessionId: "s1" }), revokeAll: jest.fn() };
  const principals: any = { load: jest.fn().mockResolvedValue({ id: "a1", type: "ADMIN", email: "", roles: ["SUPER_ADMIN"], permissions: ["admin.manage"] }) };
  const audit: any = { record: jest.fn(), recordInTx: jest.fn() };
  const jwt: any = {
    signAsync: jest.fn(async (p: any) => `signed:${JSON.stringify(p)}`),
    verifyAsync: jest.fn(async (t: string) => JSON.parse(t.replace("signed:", ""))),
  };
  const config: any = {
    get: jest.fn((k: string) => (k === "adminLock" ? { attempts: 5, windowMinutes: 15, lockMinutes: 30, totpIssuer: "NAAMPATA Admin", require2fa } : { refreshSecret: "rs" })),
  };
  const svc = new AdminAuthService(prisma, passwords, sessions, principals, audit, jwt, config);
  return { svc, prisma, tx, passwords, sessions, audit, jwt };
}

describe("AdminAuthService login", () => {
  it("asks for a code when 2FA is on", async () => {
    const { svc, prisma, passwords } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow());
    passwords.verify.mockResolvedValue(true);
    const res: any = await svc.login({ email: "root@naampata.test", password: "pw" }, client);
    expect(res.twoFactorRequired).toBe(true);
    expect(res.challengeToken).toContain("admin-2fa");
  });

  it("returns setup-required when there is no second factor yet", async () => {
    const { svc, prisma, passwords } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ twoFactorEnabled: false, twoFactorSecret: null, mustResetPassword: true }));
    passwords.verify.mockResolvedValue(true);
    const res: any = await svc.login({ email: "root@naampata.test", password: "pw" }, client);
    expect(res).toMatchObject({ setupRequired: true, mustResetPassword: true });
    expect(res.setupToken).toContain("admin-2fa-setup");
  });

  it("locks the account on the 5th wrong password and says so", async () => {
    const { svc, prisma, passwords, audit } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow());
    passwords.verify.mockResolvedValue(false);
    prisma.loginAttempt.count.mockResolvedValue(4);
    await expect(svc.login({ email: "root@naampata.test", password: "x" }, client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.adminUser.update.mock.calls.at(-1)[0].data.status).toBeUndefined();

    prisma.loginAttempt.count.mockResolvedValue(5);
    const err = await svc.login({ email: "root@naampata.test", password: "x" }, client).catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(423);
    expect(prisma.adminUser.update.mock.calls.at(-1)[0].data).toMatchObject({ status: "LOCKED" });
    expect(audit.record.mock.calls.map((c: any) => c[0].action)).toContain("ADMIN_LOCKED");
  });

  it("refuses while locked and unlocks itself when the time is up", async () => {
    const { svc, prisma, passwords } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ status: "LOCKED", lockedUntil: new Date(Date.now() + 10 * 60_000) }));
    await expect(svc.login({ email: "root@naampata.test", password: "pw" }, client)).rejects.toMatchObject({ status: 423 });
    expect(passwords.verify).not.toHaveBeenCalled();

    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ status: "LOCKED", lockedUntil: new Date(Date.now() - 1000) }));
    passwords.verify.mockResolvedValue(true);
    const res: any = await svc.login({ email: "root@naampata.test", password: "pw" }, client);
    expect(res.twoFactorRequired).toBe(true);
    expect(prisma.adminUser.update.mock.calls[0][0].data).toMatchObject({ status: "ACTIVE", lockedUntil: null });
  });

  it("does not reveal whether the email exists", async () => {
    const { svc, prisma } = build();
    prisma.adminUser.findUnique.mockResolvedValue(null);
    await expect(svc.login({ email: "no@x.y", password: "pw" }, client)).rejects.toThrow("Invalid email or password.");
  });
});

describe("AdminAuthService with ADMIN_2FA_REQUIRED=false", () => {
  it("signs in with email and password only, even when 2FA is enrolled", async () => {
    const { svc, prisma, passwords } = build(false);
    prisma.adminUser.findUnique.mockResolvedValue(adminRow());
    passwords.verify.mockResolvedValue(true);
    const res: any = await svc.login({ email: "root@naampata.test", password: "pw" }, client);
    expect(res.twoFactorRequired).toBeUndefined();
    expect(res.accessToken).toBe("a");
    expect(res.admin.email).toBe("root@naampata.test");
  });

  it("asks for a new password first when the password is temporary", async () => {
    const { svc, prisma, passwords } = build(false);
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ mustResetPassword: true }));
    passwords.verify.mockResolvedValue(true);
    const res: any = await svc.login({ email: "root@naampata.test", password: "pw" }, client);
    expect(res.passwordResetRequired).toBe(true);
    expect(res.accessToken).toBeUndefined();
  });

  it("accepting an invite signs in directly without 2FA setup", async () => {
    const { svc, prisma, tx } = build(false);
    prisma.verificationToken = { findUnique: jest.fn().mockResolvedValue({ id: "t1", purpose: "ADMIN_INVITE", adminId: "a1", usedAt: null, expiresAt: new Date(Date.now() + 60_000) }) };
    tx.verificationToken = { updateMany: jest.fn().mockResolvedValue({ count: 1 }) };
    tx.adminUser.updateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ status: "ACTIVE" }));
    const res: any = await svc.acceptInvite({ token: "tok", password: "a-long-password-123" }, client);
    expect(res.accessToken).toBe("a");
    expect(res.secret).toBeUndefined();
  });
});

describe("AdminAuthService TOTP", () => {
  const challenge = `signed:${JSON.stringify({ sub: "a1", typ: "admin-2fa" })}`;

  it("accepts a valid code and starts a session with an audit row", async () => {
    const { svc, prisma, audit, sessions } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow());
    const res: any = await svc.loginWithCode({ challengeToken: challenge, code: authenticator.generate(SECRET) }, client);
    expect(res.accessToken).toBe("a");
    expect(res.admin.permissions).toEqual(["admin.manage"]);
    expect(sessions.issue).toHaveBeenCalled();
    expect(audit.recordInTx.mock.calls[0][1]).toMatchObject({ action: "ADMIN_LOGIN", actorType: "ADMIN" });
  });

  it("rejects a wrong code, counts it, and never issues a session", async () => {
    const { svc, prisma, sessions } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow());
    await expect(svc.loginWithCode({ challengeToken: challenge, code: "000000" === authenticator.generate(SECRET) ? "111111" : "000000" }, client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.loginAttempt.create).toHaveBeenCalledWith({ data: expect.objectContaining({ subjectType: "ADMIN", success: false }) });
    expect(sessions.issue).not.toHaveBeenCalled();
  });

  it("rejects a setup token used as a challenge token", async () => {
    const { svc } = build();
    await expect(svc.loginWithCode({ challengeToken: `signed:${JSON.stringify({ sub: "a1", typ: "admin-2fa-setup" })}`, code: "123456" }, client)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe("AdminAuthService recovery and invite", () => {
  it("recovery code works once for the first Super Admin and returns a new code", async () => {
    const { svc, prisma, passwords, sessions, tx } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ recoveryCodeHash: sha256("AAAAA-BBBBB-CCCCC-DDDDD") }));
    prisma.adminUser.findFirst.mockResolvedValue({ id: "a1" });
    passwords.verify.mockResolvedValue(true);
    const res: any = await svc.recoveryLogin({ email: "root@naampata.test", password: "pw", recoveryCode: "aaaaa-bbbbb-ccccc-ddddd" }, client);
    expect(res.setupRequired).toBe(true);
    expect(res.recoveryCode).toMatch(/^[0-9A-F]{5}(-[0-9A-F]{5}){3}$/);
    expect(tx.adminUser.update.mock.calls[0][0].data).toMatchObject({ twoFactorEnabled: false, twoFactorSecret: null, recoveryCodeHash: sha256(res.recoveryCode) });
    expect(sessions.revokeAll).toHaveBeenCalled();
  });

  it("recovery is refused for anyone but the first Super Admin", async () => {
    const { svc, prisma, passwords } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ recoveryCodeHash: sha256("AAAAA-BBBBB-CCCCC-DDDDD") }));
    prisma.adminUser.findFirst.mockResolvedValue({ id: "someone-else" });
    passwords.verify.mockResolvedValue(true);
    await expect(svc.recoveryLogin({ email: "root@naampata.test", password: "pw", recoveryCode: "AAAAA-BBBBB-CCCCC-DDDDD" }, client)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("confirm enables 2FA and returns a recovery code once to the first Super Admin", async () => {
    const { svc, prisma, tx } = build();
    prisma.adminUser.findUnique.mockResolvedValue(adminRow({ twoFactorEnabled: false, status: "INVITED" }));
    prisma.adminUser.findFirst.mockResolvedValue({ id: "a1" });
    const res: any = await svc.confirmTwoFactor({ setupToken: `signed:${JSON.stringify({ sub: "a1", typ: "admin-2fa-setup" })}`, code: authenticator.generate(SECRET) }, client);
    expect(tx.adminUser.update.mock.calls[0][0].data).toMatchObject({ twoFactorEnabled: true, status: "ACTIVE" });
    expect(res.recoveryCode).toBeTruthy();
    expect(res.accessToken).toBe("a");
  });
});
