import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthGuard } from "@nestjs/passport";
import type { Request } from "express";
import { AUDIENCE_KEY, IS_OPTIONAL_AUTH_KEY, IS_PUBLIC_KEY, PERMISSIONS_KEY, ROLES_KEY } from "../decorators";
import type { Principal, PrincipalType } from "../interfaces/principal";

const principalOf = (ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request & { user?: Principal }>().user;

/** Global: every route needs a valid access token unless it is @Public() or @OptionalAuth(). */
@Injectable()
export class JwtAuthGuard extends AuthGuard("jwt") {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(IS_OPTIONAL_AUTH_KEY, targets)) {
      try {
        await super.canActivate(ctx);
      } catch {
        /* an invalid or missing token on an optional route just means "not signed in" */
      }
      return true;
    }
    return (await super.canActivate(ctx)) as boolean;
  }
}

/** Global: @Audience('ADMIN') routes refuse app-user tokens and the reverse. */
@Injectable()
export class AudienceGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const wanted = this.reflector.getAllAndOverride<PrincipalType | undefined>(AUDIENCE_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!wanted) return true;
    const principal = principalOf(ctx);
    if (!principal || principal.type !== wanted) throw new ForbiddenException("This endpoint is not available for your account type.");
    return true;
  }
}

/** Global: @Roles('A','B') needs any of them. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<string[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const principal = principalOf(ctx);
    if (!principal || !roles.some((r) => principal.roles.includes(r))) throw new ForbiddenException("You do not have the role this action needs.");
    return true;
  }
}

/** Global: @Permissions('x.y') needs every listed key. Keys come from the principal loaded server-side. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const needed = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!needed?.length) return true;
    const principal = principalOf(ctx);
    if (!principal || !needed.every((p) => principal.permissions.includes(p))) throw new ForbiddenException("You do not have permission to do this.");
    return true;
  }
}
