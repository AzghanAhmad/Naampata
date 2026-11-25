import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import type { Principal } from "../common/interfaces/principal";
import type { AppConfig } from "../config/configuration";
import { PrismaService } from "../prisma/prisma.service";
import type { AccessTokenPayload } from "./auth.constants";
import { PrincipalService } from "./principal.service";

const TOUCH_AFTER_MS = 60_000;

/** "jwt" strategy: a valid signature is not enough, the session must be live and the account must still be allowed in. */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor(
    config: ConfigService<AppConfig, true>,
    private readonly prisma: PrismaService,
    private readonly principals: PrincipalService,
  ) {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), ignoreExpiration: false, secretOrKey: config.get("jwt", { infer: true }).accessSecret });
  }

  async validate(payload: AccessTokenPayload): Promise<Principal> {
    if (!payload?.sub || !payload.sid || (payload.typ !== "user" && payload.typ !== "admin")) throw new UnauthorizedException();
    const type = payload.typ === "admin" ? "ADMIN" : "USER";
    const session = await this.prisma.session.findUnique({ where: { id: payload.sid }, select: { userId: true, adminId: true, revokedAt: true, expiresAt: true, lastUsedAt: true } });
    const owner = type === "ADMIN" ? session?.adminId : session?.userId;
    if (!session || owner !== payload.sub || session.revokedAt || session.expiresAt <= new Date()) throw new UnauthorizedException("Your session has ended. Sign in again.");

    const principal = await this.principals.load(type, payload.sub, payload.sid);
    if (!principal) throw new UnauthorizedException("Your session has ended. Sign in again.");

    if (!session.lastUsedAt || Date.now() - session.lastUsedAt.getTime() > TOUCH_AFTER_MS) void this.touch(payload.sid);
    return principal;
  }

  private async touch(id: string) {
    try {
      await this.prisma.session.update({ where: { id }, data: { lastUsedAt: new Date() } });
    } catch {
      /* usage tracking is best effort */
    }
  }
}
