import { SITE_URL } from "@/constants/site-url";
/** Public, non-secret configuration only. Provider secrets live on the backend (Technical Stack 6.8). */
/** Accepts the API address with or without /api/v1 (a missing suffix was the most common deployment mistake). */
function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /\/api\/v\d+$/.test(trimmed) ? trimmed : `${trimmed}/api/v1`;
}

export const env = {
  apiUrl: normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL ?? ""),
  siteUrl: SITE_URL,
  /** Public OAuth client ID for Google sign-in (not a secret). The same value is GOOGLE_CLIENT_ID on the backend. */
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "",
  /** Sign in with Apple: the Services ID and a registered HTTPS return URL (both public). The Services ID is APPLE_CLIENT_ID on the backend. */
  appleClientId: process.env.NEXT_PUBLIC_APPLE_CLIENT_ID ?? "",
  appleRedirectUri: process.env.NEXT_PUBLIC_APPLE_REDIRECT_URI ?? "",
  /** Maps Embed API key: read-only detail-page map only. */
  googleMapsEmbedKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY ?? "",
  /** Maps JavaScript API key: owner pin screen only. The old single-key name stays as a fallback. */
  googleMapsJsKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
  /** Store pages for the "Buy in the NAAMPATA app" button on /business. Empty = no link, a neutral note is shown. */
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL ?? "",
  playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? "",
  /** "mock" serves data from services/mock until the NestJS API exists. */
  dataSource: (process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock") as "mock" | "api",
  /** PRD-03/Risk Register: set to show a site-wide maintenance or incident line (no redeploy of copy needed beyond env). */
  statusMessage: process.env.NEXT_PUBLIC_STATUS_MESSAGE ?? "",
  searchProvider: (process.env.NEXT_PUBLIC_SEARCH_PROVIDER ?? "naampata") as "naampata" | "google",
} as const;

export const useMocks = env.dataSource === "mock" || !env.apiUrl;
