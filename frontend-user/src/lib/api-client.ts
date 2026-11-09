import { env } from "@/config/env";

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

type Query = Record<string, string | number | boolean | undefined | null | string[]>;

function buildUrl(path: string, query?: Query) {
  const url = new URL(path.replace(/^\//, ""), env.apiUrl.endsWith("/") ? env.apiUrl : `${env.apiUrl}/`);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === "") continue;
      if (Array.isArray(v)) v.forEach((x) => url.searchParams.append(k, x));
      else url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

function readCsrfToken() {
  if (typeof document === "undefined") return undefined;
  return document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/)?.[1];
}

interface RequestOptions {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  /** Next.js fetch cache hints for server components. */
  next?: { revalidate?: number; tags?: string[] };
}

/**
 * The only place the app talks HTTP. Sessions are HttpOnly cookies set by the API (TS 6.10),
 * and every state-changing request carries the CSRF check token.
 */
async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    const csrf = readCsrfToken();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }
  const res = await fetch(buildUrl(path, opts.query), {
    method,
    headers,
    credentials: "include",
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    next: opts.next,
  });
  if (!res.ok) {
    let payload: { code?: string; message?: string; details?: unknown } = {};
    try {
      payload = await res.json();
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, payload.code ?? `HTTP_${res.status}`, payload.message ?? res.statusText, payload.details);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Multipart upload (photos). No Content-Type header: the browser sets the boundary. Same credentials and CSRF as JSON calls. */
async function uploadFile<T>(path: string, file: File, field = "file"): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const csrf = readCsrfToken();
  if (csrf) headers["X-CSRF-Token"] = csrf;
  const form = new FormData();
  form.append(field, file);
  const res = await fetch(buildUrl(path), { method: "POST", headers, credentials: "include", body: form });
  if (!res.ok) {
    let payload: { code?: string; message?: string; details?: unknown } = {};
    try { payload = await res.json(); } catch { /* non-JSON error body */ }
    throw new ApiError(res.status, payload.code ?? `HTTP_${res.status}`, payload.message ?? res.statusText, payload.details);
  }
  return (await res.json()) as T;
}

export const api = {
  uploadFile,
  get: <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PUT", path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
  delete: <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, opts),
};

export function errorMessage(err: unknown, fallback = "Something went wrong. Try again in a moment.") {
  if (err instanceof ApiError || err instanceof Error) return err.message || fallback;
  return fallback;
}
