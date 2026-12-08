import { createParamDecorator, ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Request } from "express";
import type { Principal, PrincipalType } from "../interfaces/principal";

export const IS_PUBLIC_KEY = "isPublic";
export const IS_OPTIONAL_AUTH_KEY = "isOptionalAuth";
export const ROLES_KEY = "roles";
export const PERMISSIONS_KEY = "permissions";
export const AUDIENCE_KEY = "audience";

/** No authentication needed. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Anyone may call it; a valid token, when sent, still identifies the caller (for example to record who searched). */
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

/** The caller must hold at least one of these roles (role keys such as SUPER_ADMIN). */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/** The caller must hold ALL of these permission keys. */
export const Permissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);

/** Restricts a route to admin staff tokens or to app user tokens. */
export const Audience = (type: PrincipalType) => SetMetadata(AUDIENCE_KEY, type);

/** The authenticated principal; `undefined` on public routes without a token. */
export const CurrentUser = createParamDecorator((field: keyof Principal | undefined, ctx: ExecutionContext) => {
  const principal = ctx.switchToHttp().getRequest<Request & { user?: Principal }>().user;
  return field ? principal?.[field] : principal;
});

export interface ClientInfoValue {
  ipAddress: string | undefined;
  userAgent: string | undefined;
  /** Visitor country from the CDN/proxy header (cf-ipcountry, x-vercel-ip-country, x-country-code); unvalidated. */
  countryHeader?: string;
}

/** IP address and user agent, for audit rows and sessions. */
export const ClientInfo = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientInfoValue => {
  const req = ctx.switchToHttp().getRequest<Request>();
  const raw = req.headers["cf-ipcountry"] ?? req.headers["x-vercel-ip-country"] ?? req.headers["x-country-code"];
  const countryHeader = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase() || undefined;
  return { ipAddress: req.ip, userAgent: req.headers["user-agent"], countryHeader };
});
