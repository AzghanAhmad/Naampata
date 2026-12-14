import { randomBytes } from "crypto";
import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Optional, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { authenticator } from "otplib";
import { AuditService } from "../audit/audit.service";
import { CatalogDocsService } from "../catalog/catalog-docs.service";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { safeEqual, sha256 } from "../common/utils/crypto";
import type { AppConfig } from "../config/configuration";
import { PrismaService } from "../prisma/prisma.service";
import { CHALLENGE_TTL_SECONDS, SETUP_TTL_SECONDS } from "./auth.constants";
import type { AdminInviteAcceptDto, AdminLoginDto, AdminPasswordResetDto, AdminRecoveryLoginDto, AdminTwoFactorConfirmDto, AdminTwoFactorLoginDto, AdminTwoFactorSetupDto } from "./dto/admin-auth.dto";
import { PasswordService } from "./password.service";
import { PrincipalService } from "./principal.service";
import { SessionService } from "./session.service";

const INVALID = "Invalid email or password.";
const totp = authenticator.clone({ window: 1 });

type AdminRow = NonNullable<Awaited<ReturnType<PrismaService["adminUser"]["findUnique"]>>>;
interface StepPayload {
  sub: string;
  typ: "admin-2fa" | "admin-2fa-setup";
}

/** Admin sign-in (AP 3.1, 5.1, 8): password, then a 6-digit TOTP code. Failures of either step count toward the lock. */
@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly principals: PrincipalService,
    private readonly audit: AuditService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    @Optional() private readonly emergency?: CatalogDocsService,
  ) {}

  private get lockCfg() {
    return this.config.get("adminLock", { infer: true });
  }

  private get stepSecret() {
    return this.config.get("jwt", { infer: true }).refreshSecret; // step tokens never validate as access tokens: different secret and typ
  }

  private signStep(adminId: string, typ: StepPayload["typ"], ttlSeconds: number) {
    return this.jwt.signAsync({ sub: adminId, typ } satisfies StepPayload, { secret: this.stepSecret, expiresIn: ttlSeconds });
  }

  private async readStep(token: string, typ: StepPayload["typ"]): Promise<string> {
    try {
      const p = await this.jwt.verifyAsync<StepPayload>(token, { secret: this.stepSecret });
      if (p.typ === typ && p.sub) return p.sub;
    } catch {
      /* fall through */
    }
    throw new UnauthorizedException("This step has expired. Start the sign-in again.");
  }

  private async loadAdmin(id: string): Promise<AdminRow> {
    const admin = await this.prisma.adminUser.findUnique({ where: { id } });
    if (!admin) throw new UnauthorizedException("This step has expired. Start the sign-in again.");
    return admin;
  }

  private locked(until: Date) {
    const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
    return new HttpException({ code: "ACCOUNT_LOCKED", message: `This account is locked after too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` }, HttpStatus.LOCKED);
  }

  /** LOCKED accounts unlock themselves when the time is up (AP 8). */
  private async assertNotLocked(admin: AdminRow) {
    const now = new Date();
    if (admin.lockedUntil && admin.lockedUntil > now) throw this.locked(admin.lockedUntil);
    if (admin.status === "LOCKED") {
      await this.prisma.adminUser.update({ where: { id: admin.id }, data: { status: "ACTIVE", lockedUntil: null, failedLoginCount: 0 } });
      admin.status = "ACTIVE";
      admin.lockedUntil = null;
      await this.audit.record({ actorId: admin.id, actorType: "ADMIN", action: "ADMIN_UNLOCKED", resourceType: "AdminUser", resourceId: admin.id, note: "Lock expired" });
    }
  }

  /** Records a failed step. The Nth failure inside the window locks the account; the caller gets the "locked" answer at once. */
  private async fail(admin: AdminRow | null, email: string, client: ClientInfoValue, reason: string, message = INVALID): Promise<never> {
    const meta = { ipAddress: client.ipAddress, userAgent: client.userAgent };
    await this.prisma.loginAttempt.create({ data: { email, subjectType: "ADMIN", success: false, ipAddress: client.ipAddress, userAgent: client.userAgent?.slice(0, 300) } });
    if (!admin) throw new UnauthorizedException(message);

    const { attempts, windowMinutes, lockMinutes } = this.lockCfg;
    const lastOk = await this.prisma.loginAttempt.findFirst({ where: { email, subjectType: "ADMIN", success: true }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const windowStart = new Date(Date.now() - windowMinutes * 60_000);
    const since = lastOk && lastOk.createdAt > windowStart ? lastOk.createdAt : windowStart;
    const count = await this.prisma.loginAttempt.count({ where: { email, subjectType: "ADMIN", success: false, createdAt: { gt: since } } });
    await this.audit.record({ actorId: admin.id, actorType: "ADMIN", action: "ADMIN_LOGIN_FAILED", resourceType: "AdminUser", resourceId: admin.id, reason, ...meta });

    if (count >= attempts) {
      const until = new Date(Date.now() + lockMinutes * 60_000);
      await this.prisma.adminUser.update({ where: { id: admin.id }, data: { status: "LOCKED", lockedUntil: until, failedLoginCount: count } });
      await this.audit.record({ actorId: admin.id, actorType: "ADMIN", action: "ADMIN_LOCKED", resourceType: "AdminUser", resourceId: admin.id, metadata: { attempts: count, lockMinutes }, ...meta });
      throw this.locked(until);
    }
    await this.prisma.adminUser.update({ where: { id: admin.id }, data: { failedLoginCount: count } });
    throw new UnauthorizedException(message);
  }

  /** Password step shared by login and recovery login. Returns the admin only when the password is right and the account may sign in. */
  private async checkPassword(email: string, password: string, client: ClientInfoValue): Promise<AdminRow> {
    const admin = await this.prisma.adminUser.findUnique({ where: { email } });
    if (!admin || !admin.passwordHash || admin.status === "SUSPENDED" || admin.status === "REMOVED") {
      await this.passwords.verifyDummy(password);
      return this.fail(null, email, client, "unknown or unavailable account");
    }
    await this.assertNotLocked(admin);
    if (!(await this.passwords.verify(admin.passwordHash, password))) return this.fail(admin, email, client, "wrong password");
    return admin;
  }

  private profile(admin: Pick<AdminRow, "id" | "email" | "name" | "status" | "twoFactorEnabled" | "lastLoginAt">, principal: Pick<Principal, "roles" | "permissions">) {
    return { id: admin.id, email: admin.email, name: admin.name, status: admin.status, twoFactorEnabled: admin.twoFactorEnabled, lastLoginAt: admin.lastLoginAt, roles: principal.roles, permissions: principal.permissions };
  }

  private async startSession(admin: AdminRow, client: ClientInfoValue, extra: { recoveryCode?: string } = {}) {
    const now = new Date();
    const tokens = await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({ where: { id: admin.id }, data: { lastLoginAt: now, failedLoginCount: 0, lockedUntil: null, status: "ACTIVE" } });
      await tx.loginAttempt.create({ data: { email: admin.email, subjectType: "ADMIN", success: true, ipAddress: client.ipAddress, userAgent: client.userAgent?.slice(0, 300) } });
      await this.audit.recordInTx(tx, { actorId: admin.id, actorType: "ADMIN", action: "ADMIN_LOGIN", resourceType: "AdminUser", resourceId: admin.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
      return this.sessions.issue({ type: "ADMIN", id: admin.id }, client, { tx });
    });
    const principal = await this.principals.load("ADMIN", admin.id, tokens.sessionId);
    if (!principal) throw new ForbiddenException("This account cannot sign in right now.");
    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      admin: this.profile({ ...admin, status: "ACTIVE", lastLoginAt: now }, principal),
      ...(extra.recoveryCode ? { recoveryCode: extra.recoveryCode } : {}),
    };
  }

  async login(dto: AdminLoginDto, client: ClientInfoValue) {
    const admin = await this.checkPassword(dto.email, dto.password, client);
    await this.assertLoginsOpen(admin.id);
    if (!this.lockCfg.require2fa) {
      // Two-step sign-in is switched off: the password alone starts the session (a temporary password must be replaced first).
      if (admin.mustResetPassword) return { passwordResetRequired: true, mustResetPassword: true, setupToken: await this.signStep(admin.id, "admin-2fa-setup", SETUP_TTL_SECONDS) };
      return this.startSession(admin, client);
    }
    if (admin.twoFactorEnabled && admin.twoFactorSecret) {
      return { twoFactorRequired: true, challengeToken: await this.signStep(admin.id, "admin-2fa", CHALLENGE_TTL_SECONDS) };
    }
    // No second factor yet: the person must set one up before getting a session (AP 7.3).
    return { setupRequired: true, mustResetPassword: admin.mustResetPassword, setupToken: await this.signStep(admin.id, "admin-2fa-setup", SETUP_TTL_SECONDS) };
  }

  /** Emergency switch (AP 11.4): while new admin logins are paused only a Super Admin can still sign in, so the switch can be turned off again. */
  private async assertLoginsOpen(adminId: string) {
    if (!(await this.emergency?.isPaused("admin_logins"))) return;
    const isSuper = await this.prisma.adminUser.count({ where: { id: adminId, roles: { some: { role: { key: "SUPER_ADMIN" } } } } });
    if (!isSuper) throw new ServiceUnavailableException("New admin sign-ins are paused. Ask a Super Admin.");
  }

  /** Two-step sign-in off: replaces a temporary password, then signs the admin in. */
  async resetPassword(dto: AdminPasswordResetDto, client: ClientInfoValue) {
    if (this.lockCfg.require2fa) throw new BadRequestException("Use the two-step setup to change the password.");
    const admin = await this.loadAdmin(await this.readStep(dto.setupToken, "admin-2fa-setup"));
    if (admin.status === "SUSPENDED" || admin.status === "REMOVED") throw new ForbiddenException("This account cannot sign in right now.");
    await this.assertNotLocked(admin);
    if (!admin.mustResetPassword) throw new BadRequestException("This account does not need a new password.");
    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.adminUser.update({ where: { id: admin.id }, data: { passwordHash, mustResetPassword: false } });
    await this.audit.record({ actorId: admin.id, actorType: "ADMIN", action: "ADMIN_PASSWORD_CHANGED", resourceType: "AdminUser", resourceId: admin.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    return this.startSession({ ...admin, passwordHash, mustResetPassword: false }, client);
  }

  async loginWithCode(dto: AdminTwoFactorLoginDto, client: ClientInfoValue) {
    const admin = await this.loadAdmin(await this.readStep(dto.challengeToken, "admin-2fa"));
    if (admin.status === "SUSPENDED" || admin.status === "REMOVED") throw new UnauthorizedException(INVALID);
    await this.assertNotLocked(admin);
    if (!admin.twoFactorEnabled || !admin.twoFactorSecret) throw new UnauthorizedException("Start the sign-in again.");
    if (!totp.check(dto.code, admin.twoFactorSecret)) return this.fail(admin, admin.email, client, "wrong 2FA code", "That code is not right. Try the current code from your authenticator app.");
    return this.startSession(admin, client);
  }

  /** Only the first-created Super Admin may use a recovery code (AP 7.4). */
  private async isFirstSuperAdmin(adminId: string) {
    const first = await this.prisma.adminUser.findFirst({ where: { roles: { some: { role: { key: "SUPER_ADMIN" } } } }, orderBy: { createdAt: "asc" }, select: { id: true } });
    return first?.id === adminId;
  }

  private newRecoveryCode() {
    return (randomBytes(10).toString("hex").toUpperCase().match(/.{5}/g) as string[]).join("-");
  }

  async recoveryLogin(dto: AdminRecoveryLoginDto, client: ClientInfoValue) {
    const admin = await this.checkPassword(dto.email, dto.password, client);
    const code = dto.recoveryCode.trim().toUpperCase();
    const valid = !!admin.recoveryCodeHash && (await this.isFirstSuperAdmin(admin.id)) && safeEqual(admin.recoveryCodeHash, sha256(code));
    if (!valid) return this.fail(admin, admin.email, client, "wrong recovery code", "That recovery code is not valid.");

    const recoveryCode = this.newRecoveryCode();
    await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({ where: { id: admin.id }, data: { recoveryCodeHash: sha256(recoveryCode), twoFactorEnabled: false, twoFactorSecret: null } });
      await this.sessions.revokeAll({ type: "ADMIN", id: admin.id }, undefined, tx);
      await this.audit.recordInTx(tx, { actorId: admin.id, actorType: "ADMIN", action: "ADMIN_RECOVERY_CODE_USED", resourceType: "AdminUser", resourceId: admin.id, note: "2FA reset; new recovery code issued", ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    return { setupRequired: true, mustResetPassword: admin.mustResetPassword, setupToken: await this.signStep(admin.id, "admin-2fa-setup", SETUP_TTL_SECONDS), recoveryCode };
  }

  async acceptInvite(dto: AdminInviteAcceptDto, client: ClientInfoValue) {
    const record = await this.prisma.verificationToken.findUnique({ where: { tokenHash: sha256(dto.token) } });
    const bad = () => new BadRequestException("This invite link is invalid or has expired. Ask a Super Admin for a new one.");
    if (!record || record.purpose !== "ADMIN_INVITE" || !record.adminId || record.usedAt || record.expiresAt <= new Date()) throw bad();

    const adminId = record.adminId;
    const passwordHash = await this.passwords.hash(dto.password);
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.verificationToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count === 0) throw bad();
      const done = await tx.adminUser.updateMany({ where: { id: adminId, status: "INVITED" }, data: { passwordHash, mustResetPassword: false } });
      if (done.count === 0) throw bad();
      await this.audit.recordInTx(tx, { actorId: adminId, actorType: "ADMIN", action: "ADMIN_INVITE_ACCEPTED", resourceType: "AdminUser", resourceId: adminId, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    if (!this.lockCfg.require2fa) return this.startSession(await this.loadAdmin(adminId), client);
    return this.beginSetup(await this.loadAdmin(adminId), client);
  }

  /** Creates (or replaces) a not-yet-confirmed TOTP secret and returns it once with the otpauth URL. */
  private async beginSetup(admin: AdminRow, client: ClientInfoValue, newPassword?: string) {
    if (admin.status === "SUSPENDED" || admin.status === "REMOVED") throw new ForbiddenException("This account cannot sign in right now.");
    if (admin.twoFactorEnabled) throw new BadRequestException("Two-step sign-in is already set up for this account.");
    const secret = authenticator.generateSecret();
    const data: { twoFactorSecret: string; passwordHash?: string; mustResetPassword?: boolean } = { twoFactorSecret: secret };
    if (admin.mustResetPassword) {
      if (!newPassword) throw new BadRequestException("Choose a new password to continue.");
      data.passwordHash = await this.passwords.hash(newPassword);
      data.mustResetPassword = false;
    } else if (newPassword) {
      data.passwordHash = await this.passwords.hash(newPassword);
    }
    await this.prisma.adminUser.update({ where: { id: admin.id }, data });
    await this.audit.record({ actorId: admin.id, actorType: "ADMIN", action: "ADMIN_2FA_SETUP_STARTED", resourceType: "AdminUser", resourceId: admin.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    return {
      setupToken: await this.signStep(admin.id, "admin-2fa-setup", SETUP_TTL_SECONDS),
      otpauthUrl: authenticator.keyuri(admin.email, this.lockCfg.totpIssuer, secret),
      secret,
    };
  }

  async setupTwoFactor(dto: AdminTwoFactorSetupDto, client: ClientInfoValue) {
    const admin = await this.loadAdmin(await this.readStep(dto.setupToken, "admin-2fa-setup"));
    return this.beginSetup(admin, client, dto.newPassword);
  }

  async confirmTwoFactor(dto: AdminTwoFactorConfirmDto, client: ClientInfoValue) {
    const admin = await this.loadAdmin(await this.readStep(dto.setupToken, "admin-2fa-setup"));
    if (admin.status === "SUSPENDED" || admin.status === "REMOVED") throw new ForbiddenException("This account cannot sign in right now.");
    await this.assertNotLocked(admin);
    if (admin.twoFactorEnabled) throw new BadRequestException("Two-step sign-in is already set up for this account.");
    if (admin.mustResetPassword) throw new BadRequestException("Choose a new password first.");
    if (!admin.twoFactorSecret) throw new BadRequestException("Start the two-step setup first.");
    if (!totp.check(dto.code, admin.twoFactorSecret)) return this.fail(admin, admin.email, client, "wrong 2FA setup code", "That code is not right. Try the current code from your authenticator app.");

    // The first-created Super Admin gets a recovery code, shown once (AP 7.4). A code that already exists is kept.
    let recoveryCode: string | undefined;
    if (!admin.recoveryCodeHash && (await this.isFirstSuperAdmin(admin.id))) recoveryCode = this.newRecoveryCode();
    await this.prisma.$transaction(async (tx) => {
      await tx.adminUser.update({ where: { id: admin.id }, data: { twoFactorEnabled: true, status: "ACTIVE", ...(recoveryCode ? { recoveryCodeHash: sha256(recoveryCode) } : {}) } });
      await this.audit.recordInTx(tx, { actorId: admin.id, actorType: "ADMIN", action: "ADMIN_2FA_ENABLED", resourceType: "AdminUser", resourceId: admin.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    });
    return this.startSession({ ...admin, twoFactorEnabled: true, status: "ACTIVE" }, client, { recoveryCode });
  }

  async refresh(refreshToken: string, client: ClientInfoValue) {
    const { accessToken, refreshToken: next, expiresIn } = await this.sessions.rotate(refreshToken, "ADMIN", client);
    return { accessToken, refreshToken: next, expiresIn };
  }

  async logout(principal: Principal, client: ClientInfoValue) {
    if (principal.sessionId) await this.sessions.revoke(principal.sessionId);
    await this.audit.record({ actorId: principal.id, actorType: "ADMIN", action: "ADMIN_LOGOUT", resourceType: "AdminUser", resourceId: principal.id, ipAddress: client.ipAddress, userAgent: client.userAgent });
    return { message: "Signed out." };
  }

  async me(principal: Principal) {
    const admin = await this.prisma.adminUser.findUnique({ where: { id: principal.id }, select: { id: true, email: true, name: true, status: true, twoFactorEnabled: true, lastLoginAt: true } });
    if (!admin) throw new UnauthorizedException();
    return this.profile(admin, principal);
  }
}
