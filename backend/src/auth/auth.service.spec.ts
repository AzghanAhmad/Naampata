import { ForbiddenException, HttpException, UnauthorizedException, BadRequestException } from "@nestjs/common";
import { sha256 } from "../common/utils/crypto";
import { AuthService } from "./auth.service";

const client = { ipAddress: "1.2.3.4", userAgent: "jest" };

function build() {
  const tx: any = {
    user: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    verificationToken: { create: jest.fn(), updateMany: jest.fn() },
    loginAttempt: { create: jest.fn() },
    emailCode: { create: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };
  const prisma: any = {
    ...tx,
    user: { ...tx.user, findUnique: jest.fn() },
    country: { findUnique: jest.fn().mockResolvedValue(null) },
    emailCode: { ...tx.emailCode, findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]), update: jest.fn(), updateMany: jest.fn() },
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

  it("creates the user, role, profile and a hashed code in one transaction, emails the code and answers with a challenge", async () => {
    const { svc, prisma, tx, email } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    tx.user.create.mockResolvedValue({ id: "u1" });
    const res = await svc.register(dto, client);
    await new Promise((r) => setImmediate(r)); // the mail is sent in the background
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const data = tx.user.create.mock.calls[0][0].data;
    expect(data.passwordHash).toBe("HASH");
    expect(data.status).toBe("UNVERIFIED");
    expect(data.displayName).toBe("Ada L.");
    expect(data.roles.create.role.connect.key).toBe("USER");
    const stored = tx.emailCode.create.mock.calls[0][0].data;
    expect(stored.purpose).toBe("JOIN");
    const sent = email.send.mock.calls[0][0];
    const code = /code is (\d{6})/.exec(sent.text)![1];
    expect(sent.text).toContain("verify-email?token=");
    expect(stored.codeHash).toBe(sha256(stored.id + ":" + code));
    expect(stored.codeHash).not.toContain(code);
    expect(res).toEqual({ challengeId: stored.id, maskedEmail: "a•••@b.c", delivery: "SENT", sends: 1 });
  });

  it("saves the country from the region hint, then from the proxy header, only when it is a known country", async () => {
    const known = async ({ where }: any) => (where.code === "PK" ? { code: "PK" } : null);
    const mk = () => {
      const x = build();
      x.prisma.user.findUnique.mockResolvedValue(null);
      x.tx.user.create.mockResolvedValue({ id: "u1" });
      x.prisma.country.findUnique.mockImplementation(known);
      return x;
    };
    const a = mk();
    await a.svc.register({ ...dto, regionHint: "pk" }, client);
    expect(a.tx.user.create.mock.calls[0][0].data.countryCode).toBe("PK");
    const b = mk();
    await b.svc.register({ ...dto, regionHint: "ZZ" }, { ...client, countryHeader: "PK" });
    expect(b.tx.user.create.mock.calls[0][0].data.countryCode).toBe("PK");
    const c = mk();
    await c.svc.register({ ...dto, regionHint: "not-a-region" }, { ...client, countryHeader: "XX" });
    expect(c.tx.user.create.mock.calls[0][0].data.countryCode).toBeNull();
  });

  it("an email already registered gets the same challenge shape, no code, and the owner gets a notice", async () => {
    const { svc, prisma, tx, email } = build();
    prisma.user.findUnique.mockResolvedValue({ id: "x" });
    const res = await svc.register(dto, client);
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.emailCode.create).not.toHaveBeenCalled();
    expect(Object.keys(res).sort()).toEqual(["challengeId", "delivery", "maskedEmail", "sends"]);
    expect(res.maskedEmail).toBe("a•••@b.c");
    expect(email.send).toHaveBeenCalledTimes(1);
    const mail = email.send.mock.calls[0][0];
    expect(mail.to).toBe("a@b.c");
    expect(mail.text).toContain("Someone tried to create an account with your email");
    expect(mail.text).not.toMatch(/\d{6}/);
    for (let i = 0; i < 4; i++) await expect(svc.verifyCode(res.challengeId, "123456", client)).rejects.toMatchObject({ response: { code: "CODE_INVALID" } });
    await expect(svc.verifyCode(res.challengeId, "123456", client)).rejects.toMatchObject({ response: { code: "CODE_TOO_MANY_TRIES" } });
  });

  it("a mail provider failure does not fail the join", async () => {
    const { svc, prisma, tx, email } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    tx.user.create.mockResolvedValue({ id: "u1" });
    email.send.mockRejectedValue(new Error("provider down"));
    await expect(svc.register(dto, client)).resolves.toHaveProperty("challengeId");
  });
});

describe("AuthService email codes", () => {
  const ID = "11111111-1111-1111-1111-111111111111";
  const live = (over: Record<string, unknown> = {}) => ({ id: ID, purpose: "JOIN", userId: "u1", codeHash: sha256(ID + ":123456"), attempts: 0, usedAt: null, expiresAt: new Date(Date.now() + 60_000), ...over });

  it("the right code verifies the email and signs in", async () => {
    const { svc, prisma, tx } = build();
    prisma.emailCode.findUnique.mockResolvedValue(live());
    prisma.emailCode.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue(userRow({ status: "UNVERIFIED", emailVerifiedAt: null }));
    tx.user.updateMany.mockResolvedValue({ count: 1 });
    const res = await svc.verifyCode(ID, "123456", client);
    expect(res.accessToken).toBe("a");
    expect(res.user.status).toBe("ACTIVE");
    expect(res.user.emailVerified).toBe(true);
  });

  it("a wrong code counts a try, and the fifth one locks the code", async () => {
    const { svc, prisma } = build();
    prisma.emailCode.findUnique.mockResolvedValue(live());
    prisma.emailCode.update.mockResolvedValueOnce({ attempts: 1 }).mockResolvedValueOnce({ attempts: 5 });
    await expect(svc.verifyCode(ID, "000000", client)).rejects.toMatchObject({ response: { code: "CODE_INVALID" } });
    await expect(svc.verifyCode(ID, "000000", client)).rejects.toMatchObject({ response: { code: "CODE_TOO_MANY_TRIES" } });
    prisma.emailCode.findUnique.mockResolvedValue(live({ attempts: 5 }));
    await expect(svc.verifyCode(ID, "123456", client)).rejects.toMatchObject({ response: { code: "CODE_TOO_MANY_TRIES" } });
  });

  it("an expired code says expired", async () => {
    const { svc, prisma } = build();
    prisma.emailCode.findUnique.mockResolvedValue(live({ expiresAt: new Date(Date.now() - 1) }));
    await expect(svc.verifyCode(ID, "123456", client)).rejects.toMatchObject({ response: { code: "CODE_EXPIRED" } });
  });

  it("resend keeps a 60 second cooldown and then sends a new code", async () => {
    const { svc, prisma, email } = build();
    prisma.emailCode.findUnique.mockResolvedValue({ purpose: "JOIN", userId: "u1", user: { email: "a@b.c", status: "UNVERIFIED" } });
    prisma.emailCode.findMany.mockResolvedValue([{ createdAt: new Date() }]);
    await expect(svc.resendCode(ID)).rejects.toMatchObject({ response: { code: "RATE_LIMITED" } });
    prisma.emailCode.findMany.mockResolvedValue([{ createdAt: new Date(Date.now() - 61_000) }]);
    const res = await svc.resendCode(ID);
    expect(res.sends).toBe(2);
    await new Promise((r) => setImmediate(r));
    expect(email.send).toHaveBeenCalledTimes(1);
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

  it("forgot-password answers the same challenge shape for an unknown email and sends nothing", async () => {
    const a = build();
    a.prisma.user.findUnique.mockResolvedValue(null);
    const unknown = await a.svc.forgotPassword({ email: "no@b.c" }, client);
    expect(a.email.send).not.toHaveBeenCalled();

    const b = build();
    b.prisma.user.findUnique.mockResolvedValue({ id: "u1", email: "no@b.c", status: "ACTIVE" });
    const known = await b.svc.forgotPassword({ email: "no@b.c" }, client);
    expect(Object.keys(known).sort()).toEqual(Object.keys(unknown).sort());
    expect(known.message).toBe("If that email has an account we sent a code.");
    expect(unknown.message).toBe(known.message);
    expect(unknown.maskedEmail).toBe(known.maskedEmail);
    expect(b.email.send.mock.calls[0][0].text).toMatch(/code is \d{6}/);
  });

  it("verify-reset-code hands out a single ticket for the right code", async () => {
    const { svc, prisma } = build();
    prisma.emailCode.findUnique.mockResolvedValue({ id: "22222222-2222-2222-2222-222222222222", purpose: "RESET_PASSWORD", userId: "u1", codeHash: sha256("22222222-2222-2222-2222-222222222222:654321"), attempts: 0, usedAt: null, expiresAt: new Date(Date.now() + 60_000) });
    prisma.emailCode.updateMany.mockResolvedValue({ count: 1 });
    const res = await svc.verifyResetCode("22222222-2222-2222-2222-222222222222", "654321");
    expect(res.resetToken).toBeTruthy();
    expect(prisma.verificationToken.create.mock.calls[0][0].data.tokenHash).toBe(sha256(res.resetToken));
  });

  it("login shows the lock message for an unknown email after repeated failures, like for a real one", async () => {
    const { svc, prisma } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.loginAttempt = { count: jest.fn().mockResolvedValue(5), create: jest.fn() };
    await expect(svc.login({ email: "no@b.c", password: "x" }, client)).rejects.toMatchObject({ response: { code: "ACCOUNT_LOCKED" } });
  });

  it("reset-password works once, revokes all sessions and confirms by email", async () => {
    const { svc, prisma, tx, sessions, email } = build();
    const record = { id: "t1", purpose: "PASSWORD_RESET", userId: "u1", usedAt: null, expiresAt: new Date(Date.now() + 60_000) };
    prisma.verificationToken.findUnique.mockResolvedValue(record);
    prisma.user.findUnique.mockResolvedValue({ email: "a@b.c" });
    tx.verificationToken.updateMany.mockResolvedValue({ count: 1 });
    await svc.resetPassword({ token: "tok", newPassword: "newpassword1" }, client);
    expect(prisma.verificationToken.findUnique.mock.calls[0][0].where.tokenHash).toBe(sha256("tok"));
    expect(sessions.revokeAll).toHaveBeenCalledWith({ type: "USER", id: "u1" }, undefined, tx);
    expect(email.send).toHaveBeenCalledTimes(1);

    tx.verificationToken.updateMany.mockResolvedValue({ count: 0 });
    await expect(svc.resetPassword({ token: "tok", newPassword: "newpassword1" }, client)).rejects.toBeInstanceOf(HttpException);
    prisma.verificationToken.findUnique.mockResolvedValue({ ...record, usedAt: new Date() });
    await expect(svc.resetPassword({ token: "tok", newPassword: "newpassword1" }, client)).rejects.toBeInstanceOf(HttpException);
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
