/**
 * The one place the public site address is decided. NEXT_PUBLIC_SITE_URL wins; otherwise the live domain,
 * and localhost only while running `next dev`. Always returned without a trailing slash.
 */
const PRODUCTION_URL = "https://naampata.com";

function resolve(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (raw && !(process.env.NODE_ENV !== "development" && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(raw))) return raw;
  return process.env.NODE_ENV === "development" ? "http://localhost:3000" : PRODUCTION_URL;
}

export const SITE_URL = resolve();

/** Absolute address for a path ("/about" or "about"); "/" gives the bare site URL. */
export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  const p = path.startsWith("/") ? path : `/${path}`;
  return p === "/" ? SITE_URL : `${SITE_URL}${p}`;
}
