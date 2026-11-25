import { randomUUID } from "crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import type { ClientInfoValue } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { durationToMs, randomToken, sha256 } from "../common/utils/crypto";
import type { AppConfig } from "../config/configuration";
import { PrismaService } from "../prisma/prisma.service";
import { ADMIN_IDLE_MINUTES, ADMIN_SESSION_HOURS, AccessTokenPayload, USER_SESSION_IDLE_DAYS } from "./auth.constants";
import { PrincipalService } from "./principal.service";

export interface SessionSubject {
  type: "USER" | "ADMIN";
  id: string;
}

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
  sessionId: string;
}

const ended = () => new UnauthorizedException("Your session has ended. Sign in again.");

/** Creates, rotates and revokes sessions. The refresh token is an opaque secret; only its sha256 hash is stored. */
@Injectable()
export class SessionService {
  private readonly accessTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly principals: PrincipalService,
    config: ConfigService<AppConfig, true>,
  ) {
    this.accessTtlSeconds = Math.floor(durationToMs(config.get("jwt", { infer: true }).accessExpiresIn) / 1000);
  }

  private initialExpiry(type: "USER" | "ADMIN", now = new Date()) {
    return new Date(now.getTime() + (type === "ADMIN" ? ADMIN_SESSION_HOURS * 3_600_000 : USER_SESSION_IDLE_DAYS * 86_400_000));
  }

  async issue(subject: SessionSubject, client: ClientInfoValue, opts: { tx?: Prisma.TransactionClient; familyId?: string; expiresAt?: Date } = {}): Promise<IssuedTokens> {
    const db = opts.tx ?? this.prisma;
    const refreshToken = randomToken(32);
    const session = await db.session.create({
      data: {
        userId: subject.type === "USER" ? subject.id : null,
        adminId: subject.type === "ADMIN" ? subject.id : null,
        tokenHash: sha256(refreshToken),
        familyId: opts.familyId ?? randomUUID(),
        userAgent: client.userAgent?.slice(0, 300),
        ipAddress: client.ipAddress,
        expiresAt: opts.expiresAt ?? this.initialExpiry(subject.type),
        lastUsedAt: new Date(),
      },
      select: { id: true },
    });
    const payload: AccessTokenPayload = { sub: subject.id, typ: subject.type === "ADMIN" ? "admin" : "user", sid: session.id };
    const accessToken = await this.jwt.signAsync(payload);
    return { accessToken, refreshToken, expiresIn: this.accessTtlSeconds, sessionId: session.id };
  }

  /** Refresh-token rotation. The old session is revoked and replaced; presenting a revoked token revokes the whole family. */
  async rotate(refreshToken: string, type: "USER" | "ADMIN", client: ClientInfoValue): Promise<IssuedTokens & { principal: Principal }> {
    const session = await this.prisma.session.findUnique({ where: { tokenHash: sha256(refreshToken) } });
    if (!session) throw ended();
    const subjectId = type === "USER" ? session.userId : session.adminId;
    if (!subjectId) throw ended();
    const now = new Date();

    if (session.revokedAt) {
      await this.revokeFamily(session.familyId);
      throw ended();
    }
    if (session.expiresAt <= now) throw ended();
    if (type === "ADMIN" && now.getTime() - (session.lastUsedAt ?? session.createdAt).getTime() > ADMIN_IDLE_MINUTES * 60_000) {
      await this.revokeFamily(session.familyId);
      throw ended();
    }
    const principal = await this.principals.load(type, subjectId);
    if (!principal) {
      await this.revokeFamily(session.familyId);
      throw ended();
    }

    const expiresAt = type === "ADMIN" ? session.expiresAt : this.initialExpiry("USER", now); // admin: absolute 12 h; user: sliding idle window
    const issued = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.session.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: now, lastUsedAt: now } });
      if (claimed.count === 0) return null; // lost a race with a second use of the same token: treat as reuse
      const next = await this.issue({ type, id: subjectId }, client, { tx, familyId: session.familyId, expiresAt });
      await tx.session.update({ where: { id: session.id }, data: { replacedById: next.sessionId } });
      return next;
    });
    if (!issued) {
      await this.revokeFamily(session.familyId);
      throw ended();
    }
    return { ...issued, principal: { ...principal, sessionId: issued.sessionId } };
  }

  revokeFamily(familyId: string) {
    return this.prisma.session.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  revoke(sessionId: string, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  /** Ends every session of an account, optionally keeping one (password change keeps the current device). */
  revokeAll(subject: SessionSubject, exceptSessionId?: string, tx?: Prisma.TransactionClient) {
    return (tx ?? this.prisma).session.updateMany({
      where: { ...(subject.type === "USER" ? { userId: subject.id } : { adminId: subject.id }), revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      data: { revokedAt: new Date() },
    });
  }
}
