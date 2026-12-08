import { env } from "@/config/env";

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

type Query = Record<string, string | number | boolean | undefined | null | string[]>;

interface RequestOptions {
  query?: Query;
  body?: unknown;
  /** A file upload (multipart). The browser sets the boundary, so no Content-Type is added. */
  form?: FormData;
  /** Extra request headers (for example the anonymous viewer key). */
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Public endpoint: never attach a token and never try to refresh on 401 (login, register, forgot password...). */
  anonymous?: boolean;
  /** Next.js fetch cache hints for server components. */
  next?: { revalidate?: number; tags?: string[] };
}

/* ------------------------------------------------------------------------------------------------
 * Session
 *
 * The short-lived access token lives in memory only. The rotating refresh token is an HttpOnly cookie
 * owned by the Next.js session proxy (`/api/auth/*`): page scripts can never read it. A readable flag
 * cookie ("naampata_session", no secret) only tells this app and the Next.js middleware that a session probably
 * exists; the API validates every call.
 * ---------------------------------------------------------------------------------------------- */

const FLAG_COOKIE = "naampata_session";
/** Same-origin Next.js route handlers that own the refresh-token cookie (see app/api/auth). */
const SESSION_PROXY = "/api";
const REFRESH_EARLY_MS = 20_000;
const REFRESH_PATH = "/auth/refresh";

let accessToken: string | null = null;
let accessExpiresAt = 0;
let refreshInFlight: Promise<boolean> | null = null;
let authLostHandler: (() => void) | null = null;

function flagPresent(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((c) => c === `${FLAG_COOKIE}=1`);
}

function jwtExpiryMs(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export const authTokens = {
  /** Called with the sign-in response: the refresh token is already an HttpOnly cookie by then. */
  set(pair: { accessToken: string }) {
    accessToken = pair.accessToken;
    accessExpiresAt = jwtExpiryMs(pair.accessToken);
  },
  /** Forget the in-memory token. The proxy clears the cookies on sign-out and on a refused refresh. */
  clear() {
    accessToken = null;
    accessExpiresAt = 0;
    // The flag cookie is readable on purpose, so it can be dropped here. The HttpOnly refresh cookie is cleared by the proxy.
    if (typeof document !== "undefined") document.cookie = `${FLAG_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  },
  /** True when this browser holds a session that can be refreshed. */
  hasSession: () => typeof window !== "undefined" && (accessToken !== null || flagPresent()),
  /** Called once when a refresh is refused, so the app can send the person to the sign-in screen. */
  onLost(handler: (() => void) | null) {
    authLostHandler = handler;
  },
};

/* ------------------------------------------------------------------------------------------------
 * HTTP
 * ---------------------------------------------------------------------------------------------- */

function buildUrl(path: string, query?: Query, method = "GET") {
  // Sign-in, refresh and sign-out (POSTs) go through the session proxy so the refresh token stays in an HttpOnly cookie.
  if (method !== "GET" && typeof window !== "undefined" && path.replace(/^\//, "").startsWith("auth/")) return `${SESSION_PROXY}/${path.replace(/^\//, "")}`;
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
      if (!flagPresent() && accessToken === null) return false;
      try {
        // No body: the proxy reads the HttpOnly cookie, rotates it and returns only the new access token.
        const res = await fetch(`${SESSION_PROXY}${REFRESH_PATH}`, { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: "{}" });
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) authTokens.clear();
          return false;
        }
        const body = (await res.json()) as { data: { accessToken: string } };
        authTokens.set(body.data);
        return true;
      } catch {
        return false; // network trouble: keep the session, the caller's request will fail on its own
      }
    };
    // One refresh at a time per browser, also across tabs (the API rotates the token: a second use would revoke the session).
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
  if ((accessToken === null || stale) && flagPresent()) await refreshSession();
}

async function send(method: string, path: string, opts: RequestOptions, isRetry = false): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json", ...opts.headers };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (!opts.anonymous) {
    await ensureAccessToken();
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  }
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query, method), {
      method,
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: opts.signal,
      next: opts.next,
    });
  } catch (err) {
    // A browser reports a blocked (CORS) or unreachable request as a bare "Failed to fetch"; never show that.
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "NETWORK_ERROR", "We couldn't reach NAAMPATA. Check your connection and try again.");
  }
  if (res.status === 401 && !opts.anonymous && !isRetry && typeof window !== "undefined") {
    // Expired or revoked access token: refresh once, retry once. A second 401 is final.
    if (flagPresent() && (await refreshSession())) return send(method, path, opts, true);
    const hadSession = accessToken !== null || flagPresent();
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

/** Fetches a file with the signed-in token and returns it as a Blob (for a "save to this device" button). */
async function download(path: string): Promise<Blob> {
  const res = await send("GET", path, { headers: { Accept: "*/*" } });
  if (!res.ok) throw await toError(res);
  return res.blob();
}

export const api = {
  download,
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, opts),
  /** List endpoints: returns the items together with the server's pagination metadata. */
  page: <T>(path: string, opts?: RequestOptions) => requestPage<T>(path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
  upload: <T>(path: string, form: FormData, opts?: RequestOptions) => request<T>("POST", path, { ...opts, form }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PUT", path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
};

/** Safe text for the screen: never a stack trace, never a raw status line. */
export function errorMessage(err: unknown, fallback = "Something went wrong. Try again in a moment.") {
  if (err instanceof ApiError) {
    if (err.status === 0) return err.message;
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
