import { NextRequest, NextResponse } from "next/server";

/**
 * Session proxy: Browser -> this route -> NestJS `/auth/*`.
 *
 * The API returns a rotating refresh token in the JSON body. It must never reach page scripts, so this
 * handler moves it into an HttpOnly cookie (only sent back to /api/auth), strips it from the response
 * the browser sees, and adds it back to refresh/logout calls. The short-lived access token still goes to
 * the browser and lives in memory only. A readable flag cookie (no secret) lets the middleware redirect guests.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REFRESH_COOKIE = "naampata_rt";
const FLAG_COOKIE = "naampata_session";
const COOKIE_PATH = "/api/auth";
const MAX_AGE_SECONDS = 90 * 24 * 60 * 60; // user sessions expire after 90 idle days
const SAME_SITE = "lax" as const;

function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /\/api\/v\d+$/.test(trimmed) ? trimmed : `${trimmed}/api/v1`;
}

const upstreamBase = normalizeApiUrl(process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "");
const secure = process.env.NODE_ENV === "production";

function problem(status: number, code: string, message: string) {
  return NextResponse.json({ success: false, error: { statusCode: status, code, message } }, { status });
}

function setSession(res: NextResponse, refreshToken: string) {
  res.cookies.set(REFRESH_COOKIE, refreshToken, { httpOnly: true, secure, sameSite: SAME_SITE, path: COOKIE_PATH, maxAge: MAX_AGE_SECONDS });
  res.cookies.set(FLAG_COOKIE, "1", { httpOnly: false, secure, sameSite: SAME_SITE, path: "/", maxAge: MAX_AGE_SECONDS });
}

function clearSession(res: NextResponse) {
  res.cookies.set(REFRESH_COOKIE, "", { httpOnly: true, secure, sameSite: SAME_SITE, path: COOKIE_PATH, maxAge: 0 });
  res.cookies.set(FLAG_COOKIE, "", { httpOnly: false, secure, sameSite: SAME_SITE, path: "/", maxAge: 0 });
}

/**
 * Browsers always send Origin on cross-site POSTs: refuse any that is not this site. Behind a hosting proxy the
 * request URL shows the container address, not the public one, so compare with the Host the visitor used.
 */
function sameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host).split(",")[0].trim();
  return originHost === host;
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  if (!upstreamBase) return problem(500, "NOT_CONFIGURED", "The API address is not configured.");
  if (!sameOrigin(req)) return problem(403, "FORBIDDEN", "Cross-site requests are not allowed.");

  const { path } = await ctx.params;
  const last = path[path.length - 1] ?? "";
  const isRefresh = last === "refresh";
  const isLogout = last === "logout" || last === "logout-all";

  let body: Record<string, unknown> = {};
  const text = await req.text();
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return problem(400, "BAD_REQUEST", "Invalid request body.");
    }
  }
  // Never trust a refresh token the page supplies: it comes from the cookie only.
  delete body.refreshToken;
  const cookieToken = req.cookies.get(REFRESH_COOKIE)?.value;
  if (isRefresh) {
    if (!cookieToken) return clearAnd(problem(401, "UNAUTHORIZED", "Please sign in."));
    body.refreshToken = cookieToken;
  } else if (isLogout && cookieToken) {
    body.refreshToken = cookieToken;
  }

  const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
  const auth = req.headers.get("authorization");
  if (auth) headers.Authorization = auth;
  const ua = req.headers.get("user-agent");
  if (ua) headers["User-Agent"] = ua;
  // Keep the visitor's address for the API's rate limits and session list.
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) headers["X-Forwarded-For"] = forwarded;
  // The CDN country for the visitor: the API saves it as the account country when the device gave no region (AL 3.1 step 7).
  for (const name of ["cf-ipcountry", "x-vercel-ip-country", "x-country-code"]) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${upstreamBase}/auth/${path.join("/")}`, { method: "POST", headers, body: JSON.stringify(body), cache: "no-store" });
  } catch {
    return problem(502, "UPSTREAM_UNAVAILABLE", "The service is unavailable. Try again in a moment.");
  }

  let payload: { success?: boolean; data?: Record<string, unknown> };
  try {
    payload = (await upstream.json()) as typeof payload;
  } catch {
    return problem(upstream.status >= 400 ? upstream.status : 502, "UPSTREAM_ERROR", "Unexpected response from the service.");
  }

  const res = NextResponse.json(payload, { status: upstream.status });
  if (upstream.ok) {
    const issued = payload.data?.refreshToken;
    if (typeof issued === "string" && issued) {
      delete payload.data?.refreshToken;
      const clean = NextResponse.json(payload, { status: upstream.status });
      setSession(clean, issued);
      return clean;
    }
    if (isLogout) clearSession(res);
    return res;
  }
  // A refused refresh means the session is over: drop the cookies so the app stops trying.
  if (isRefresh && (upstream.status === 401 || upstream.status === 403)) clearSession(res);
  if (isLogout) clearSession(res);
  return res;
}

function clearAnd(res: NextResponse) {
  clearSession(res);
  return res;
}
