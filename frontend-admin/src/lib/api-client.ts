import { env } from "@/config/env";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/* ------------------------------------------------------------------------------------------------
 * Types
 * ---------------------------------------------------------------------------------------------- */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** A paginated list exactly as the API reports it (`{ success, data: T[], meta }`). */
export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

type Query = Record<string, string | number | boolean | undefined | null | string[]>;

interface RequestOptions {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Public endpoint: never attach a token and never try to refresh on 401 (login, register, forgot password...). */
  anonymous?: boolean;
  /** Next.js fetch cache hints for server components. */
  next?: { revalidate?: number; tags?: string[] };
}

/* ------------------------------------------------------------------------------------------------
 * Token store
 *
 * The access token (15 min) lives in memory only. The rotating refresh token lives in sessionStorage
 * (this tab only, gone when it closes) so a reload keeps the staff member signed in. A readable "session present" cookie exists only so the
 * Next.js middleware can redirect guests; it carries no secret and the API validates every call.
 * XSS can read sessionStorage: keep third-party scripts off this origin, and consider moving the
 * refresh token to an HttpOnly cookie behind a Next.js route handler before launch.
 * ---------------------------------------------------------------------------------------------- */

const REFRESH_KEY = "naampata_admin_refresh_token";
const REFRESH_PATH = "/auth/admin/refresh";
const COOKIE_MAX_AGE_SECONDS = 12 * 60 * 60; // ADMIN_SESSION_HOURS = 12 (AP 6.3); the API enforces it
const REFRESH_EARLY_MS = 20_000;

let accessToken: string | null = null;
let accessExpiresAt = 0;
let refreshInFlight: Promise<boolean> | null = null;
let authLostHandler: (() => void) | null = null;

function readRefresh(): string | null {
  try {
    return window.sessionStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

function jwtExpiryMs(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function setPresenceCookie(on: boolean) {
  if (typeof document === "undefined") return;
  document.cookie = on
    ? `${SESSION_COOKIE}=1; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Strict`
    : `${SESSION_COOKIE}=; path=/; max-age=0; SameSite=Strict`;
}

export const authTokens = {
  set(pair: TokenPair) {
    accessToken = pair.accessToken;
    accessExpiresAt = jwtExpiryMs(pair.accessToken);
    try {
      window.sessionStorage.setItem(REFRESH_KEY, pair.refreshToken);
    } catch {
      /* private mode: the session lasts until the page reloads */
    }
    setPresenceCookie(true);
  },
  clear() {
    accessToken = null;
    accessExpiresAt = 0;
    try {
      window.sessionStorage.removeItem(REFRESH_KEY);
    } catch {
      /* nothing to clear */
    }
    setPresenceCookie(false);
  },
  /** True when this browser holds a session that can be refreshed. */
  hasSession: () => typeof window !== "undefined" && (accessToken !== null || readRefresh() !== null),
  /** Called once when a refresh is refused, so the app can send the person to the sign-in screen. */
  onLost(handler: (() => void) | null) {
    authLostHandler = handler;
  },
};

/* ------------------------------------------------------------------------------------------------
 * HTTP
 * ---------------------------------------------------------------------------------------------- */

function buildUrl(path: string, query?: Query) {
  const base = env.apiUrl.endsWith("/") ? env.apiUrl : `${env.apiUrl}/`;
  const url = new URL(path.replace(/^\//, ""), base);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, x));
      else url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

async function toError(res: Response): Promise<ApiError> {
  let body: { error?: { statusCode?: number; code?: string; message?: string | string[]; details?: unknown } } = {};
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  const e = body.error;
  const message = Array.isArray(e?.message) ? e?.message.join(" ") : e?.message;
  return new ApiError(res.status, e?.code ?? `HTTP_${res.status}`, message ?? res.statusText, e?.details);
}

/**
 * Exchanges the refresh token for a new pair. One request at a time per browser (also across tabs, via
 * the Web Locks API) because the API rotates the token: a second use of the old one would revoke the session.
 */
function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    const run = async (): Promise<boolean> => {
      const token = readRefresh(); // read inside the lock: another tab may have rotated it already
      if (!token) return false;
      try {
        const res = await fetch(buildUrl(REFRESH_PATH), {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: token }),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) authTokens.clear();
          return false;
        }
        const body = (await res.json()) as { data: TokenPair };
        authTokens.set(body.data);
        return true;
      } catch {
        return false; // network trouble: keep the session, the caller's request will fail on its own
      }
    };
    const locked = typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request("naampata-refresh", run) : run();
    refreshInFlight = Promise.resolve(locked).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function ensureAccessToken() {
  if (typeof window === "undefined") return;
  const stale = accessToken !== null && accessExpiresAt > 0 && accessExpiresAt - Date.now() < REFRESH_EARLY_MS;
  if ((accessToken === null || stale) && readRefresh()) await refreshSession();
}

async function send(method: string, path: string, opts: RequestOptions, isRetry = false): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (!opts.anonymous) {
    await ensureAccessToken();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  }
  const res = await fetch(buildUrl(path, opts.query), {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    next: opts.next,
  });
  if (res.status === 401 && !opts.anonymous && !isRetry && typeof window !== "undefined") {
    // Expired or revoked access token: refresh once, retry once. A second 401 is final.
    if (readRefresh() && (await refreshSession())) return send(method, path, opts, true);
    const hadSession = accessToken !== null || readRefresh() !== null;
    authTokens.clear();
    if (hadSession) authLostHandler?.();
  }
  return res;
}

/** The only place the app talks HTTP. Unwraps the API envelope `{ success, data }`. */
async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await send(method, path, opts);
  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  const body = (await res.json()) as { data?: T };
  return body.data as T;
}

async function requestPage<T>(path: string, opts: RequestOptions = {}): Promise<Page<T>> {
  const res = await send("GET", path, opts);
  if (!res.ok) throw await toError(res);
  const body = (await res.json()) as { data: T[]; meta: PageMeta };
  return { items: body.data, meta: body.meta };
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, opts),
  /** List endpoints: returns the items together with the server's pagination metadata. */
  page: <T>(path: string, opts?: RequestOptions) => requestPage<T>(path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PUT", path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
};

/** Safe text for the screen: never a stack trace, never a raw status line. */
export function errorMessage(err: unknown, fallback = "Something went wrong. Try again in a moment.") {
  if (err instanceof ApiError) {
    if (err.status === 429) return "Too many attempts. Please wait a moment and try again.";
    if (err.status === 403) return err.message || "You do not have permission to do that.";
    if (err.status >= 500) return fallback;
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/** Field-level messages from a 400 validation response, keyed by field name when the API names it. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || err.status !== 400) return {};
  const out: Record<string, string> = {};
  const details = err.details;
  const list = Array.isArray(details) ? details : [];
  for (const item of list) {
    if (typeof item === "string") {
      const field = item.split(" ")[0];
      if (field) out[field] ??= item;
    } else if (item && typeof item === "object" && "field" in item && "message" in item) {
      out[String((item as { field: unknown }).field)] ??= String((item as { message: unknown }).message);
    }
  }
  return out;
}
