import { ConflictException, ForbiddenException, HttpException, UnauthorizedException, BadRequestException } from "@nestjs/common";
import { sha256 } from "../common/utils/crypto";
import { AuthService } from "./auth.service";

const client = { ipAddress: "1.2.3.4", userAgent: "jest" };

function build() {
  const tx: any = {
    user: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    verificationToken: { create: jest.fn(), updateMany: jest.fn() },
    loginAttempt: { create: jest.fn() },
  };
  const prisma: any = {
    ...tx,
    user: { ...tx.user, findUnique: jest.fn() },
    verificationToken: { ...tx.verificationToken, findUnique: jest.fn(), findFirst: jest.fn() },
    $transaction: jest.fn(async (arg: any) => (typeof arg === "function" ? arg(tx) : Promise.all(arg))),
  };
  const passwords: any = { hash: jest.fn().mockResolvedValue("HASH"), verify: jest.fn(), verifyDummy: jest.fn() };
  const sessions: any = {
    issue: jest.fn().mockResolvedValue({ accessToken: "a", refreshToken: "r", expiresIn: 900, sessionId: "s1" }),
    revoke: jest.fn(),
    revokeAll: jest.fn(),
  };
  const principals: any = { load: jest.fn().mockResolvedValue({ id: "u1", type: "USER", email: "a@b.c", roles: ["USER"], permissions: [], businessId: null }) };
  const audit: any = { record: jest.fn(), recordInTx: jest.fn() };
  const email: any = { send: jest.fn().mockResolvedValue(true) };
  const notifications: any = { notify: jest.fn() };
  const config: any = { get: jest.fn().mockReturnValue({ userUrl: "http://app", adminUrl: "http://admin" }) };
  const svc = new AuthService(prisma, passwords, sessions, principals, audit, email, notifications, config);
  return { svc, prisma, tx, passwords, sessions, principals, audit, email, notifications };
}

const userRow = (over: Record<string, unknown> = {}) => ({
  id: "u1",
  email: "a@b.c",
  passwordHash: "H",
  firstName: "Ada",
  lastName: "L",
  displayName: "Ada L.",
  status: "ACTIVE",
  emailVerifiedAt: new Date(),
  failedLoginCount: 0,
  lockedUntil: null,
  deletionRequestedAt: null,
  ...over,
});

describe("AuthService.register", () => {
  const dto = { email: "a@b.c", password: "password123", firstName: "Ada", lastName: "Lovelace", marketingOptIn: true };

  it("creates the user, role, profile and verification token in one transaction and emails the link", async () => {
    const { svc, prisma, tx, email } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    tx.user.create.mockResolvedValue({ id: "u1", email: dto.email, status: "UNVERIFIED" });
    const res = await svc.register(dto, client);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data.passwordHash).toBe("HASH");
    expect(data.status).toBe("UNVERIFIED");
    expect(data.displayName).toBe("Ada L.");
    expect(data.roles.create.role.connect.key).toBe("USER");
    expect(tx.verificationToken.create).toHaveBeenCalledTimes(1);
    expect(tx.verificationToken.create.mock.calls[0][0].data.purpose).toBe("EMAIL_VERIFICATION");
    expect(email.send.mock.calls[0][0].text).toContain("http://app/verify-email?token=");
    expect(res).not.toHaveProperty("passwordHash");
  });

  it("rejects a duplicate email", async () => {
    const { svc, prisma, tx } = build();
    prisma.user.findUnique.mockResolvedValue({ id: "x" });
    await expect(svc.register(dto, client)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.user.create).not.toHaveBeenCalled();
  });
});

describe("AuthService.login", () => {
  it("returns tokens and the user with roles on success", async () => {
    const { svc, prisma, passwords, tx } = build();
    prisma.user.findUnique.mockResolvedValue(userRow());
    passwords.verify.mockResolvedValue(true);
    const res = await svc.login({ email: "a@b.c", password: "pw" }, client);
    expect(res.accessToken).toBe("a");
    expect(res.refreshToken).toBe("r");
    expect(res.user.roles).toEqual(["USER"]);
    expect(res.user).not.toHaveProperty("passwordHash");
    expect(tx.user.update.mock.calls[0][0].data.failedLoginCount).toBe(0);
  });

  it("gives the same message for an unknown email and a wrong password", async () => {
    const a = build();
    a.prisma.user.findUnique.mockResolvedValue(null);
    const b = build();
    b.prisma.user.findUnique.mockResolvedValue(userRow());
    b.passwords.verify.mockResolvedValue(false);
    const e1 = await a.svc.login({ email: "no@b.c", password: "x" }, client).catch((e) => e);
    const e2 = await b.svc.login({ email: "a@b.c", password: "x" }, client).catch((e) => e);
    expect(e1).toBeInstanceOf(UnauthorizedException);
    expect(e2).toBeInstanceOf(UnauthorizedException);
    expect(e1.message).toBe(e2.message);
  });

  it("locks the account after repeated failures", async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue(userRow({ failedLoginCount: 4 }));
    passwords.verify.mockResolvedValue(false);
    await expect(svc.login({ email: "a@b.c", password: "x" }, client)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.user.update.mock.calls[0][0].data.lockedUntil).toBeInstanceOf(Date);
  });

  it("refuses while locked, without checking the password", async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue(userRow({ lockedUntil: new Date(Date.now() + 60_000) }));
    const err = await svc.login({ email: "a@b.c", password: "x" }, client).catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(429);
    expect(passwords.verify).not.toHaveBeenCalled();
  });

  it("refuses a suspended account with a clear message", async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue(userRow({ status: "SUSPENDED" }));
    passwords.verify.mockResolvedValue(true);
    await expect(svc.login({ email: "a@b.c", password: "pw" }, client)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("restores an account in its deletion window", async () => {
    const { svc, prisma, passwords, tx } = build();
    prisma.user.findUnique.mockResolvedValue(userRow({ status: "DELETION_PENDING", deletionRequestedAt: new Date(Date.now() - 86_400_000) }));
    passwords.verify.mockResolvedValue(true);
    const res = await svc.login({ email: "a@b.c", password: "pw" }, client);
    expect(res.accountRestored).toBe(true);
    expect(tx.user.update.mock.calls[0][0].data).toMatchObject({ status: "ACTIVE", deletionRequestedAt: null });
  });

  it("treats an account past its deletion window as unknown", async () => {
    const { svc, prisma, passwords } = build();
    prisma.user.findUnique.mockResolvedValue(userRow({ status: "DELETION_PENDING", deletionRequestedAt: new Date(Date.now() - 40 * 86_400_000) }));
    passwords.verify.mockResolvedValue(true);
    await expect(svc.login({ email: "a@b.c", password: "pw" }, client)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe("AuthService logout and password flows", () => {
  it("logout revokes the current session", async () => {
    const { svc, sessions } = build();
    await svc.logout({ id: "u1", type: "USER", email: "", roles: [], permissions: [], sessionId: "s9" });
    expect(sessions.revoke).toHaveBeenCalledWith("s9");
  });

  it("forgot-password answers the same for unknown emails and sends nothing", async () => {
    const { svc, prisma, email } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    const res = await svc.forgotPassword({ email: "no@b.c" }, client);
    expect(res.message).toBeTruthy();
    expect(email.send).not.toHaveBeenCalled();
  });

  it("reset-password works once and revokes all sessions", async () => {
    const { svc, prisma, tx, sessions } = build();
    const record = { id: "t1", purpose: "PASSWORD_RESET", userId: "u1", usedAt: null, expiresAt: new Date(Date.now() + 60_000) };
    prisma.verificationToken.findUnique.mockResolvedValue(record);
    tx.verificationToken.updateMany.mockResolvedValue({ count: 1 });
    await svc.resetPassword({ token: "tok", newPassword: "newpassword1" }, client);
    expect(prisma.verificationToken.findUnique.mock.calls[0][0].where.tokenHash).toBe(sha256("tok"));
    expect(sessions.revokeAll).toHaveBeenCalledWith({ type: "USER", id: "u1" }, undefined, tx);

    // second use: the token is claimed already
    tx.verificationToken.updateMany.mockResolvedValue({ count: 0 });
    await expect(svc.resetPassword({ token: "tok", newPassword: "newpassword1" }, client)).rejects.toBeInstanceOf(BadRequestException);
    // a used token never gets that far
    prisma.verificationToken.findUnique.mockResolvedValue({ ...record, usedAt: new Date() });
    await expect(svc.resetPassword({ token: "tok", newPassword: "newpassword1" }, client)).rejects.toBeInstanceOf(BadRequestException);
  });

  it("change-password needs the right current password and keeps only this session", async () => {
    const { svc, prisma, passwords, sessions, tx } = build();
    prisma.user.findUnique.mockResolvedValue({ id: "u1", passwordHash: "H" });
    const principal = { id: "u1", type: "USER" as const, email: "", roles: [], permissions: [], sessionId: "s1" };
    passwords.verify.mockResolvedValue(false);
    await expect(svc.changePassword(principal, { currentPassword: "bad", newPassword: "newpassword1" }, client)).rejects.toBeInstanceOf(BadRequestException);
    passwords.verify.mockResolvedValue(true);
    await svc.changePassword(principal, { currentPassword: "old", newPassword: "newpassword1" }, client);
    expect(sessions.revokeAll).toHaveBeenCalledWith({ type: "USER", id: "u1" }, "s1", tx);
  });

  it("verify-email activates an unverified account", async () => {
    const { svc, prisma, tx } = build();
    prisma.verificationToken.findUnique.mockResolvedValue({ id: "t1", purpose: "EMAIL_VERIFICATION", userId: "u1", usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
    tx.verificationToken.updateMany.mockResolvedValue({ count: 1 });
    tx.user.updateMany.mockResolvedValue({ count: 1 });
    await svc.verifyEmail("tok", client);
    expect(tx.user.updateMany.mock.calls[0][0].data.status).toBe("ACTIVE");
  });
});
