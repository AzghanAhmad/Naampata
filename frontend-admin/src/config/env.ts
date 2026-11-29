/** Public, non-secret configuration only. Provider secrets live on the backend (Technical Stack 6.8). */
/** Accepts the API address with or without /api/v1 (a missing suffix was the most common deployment mistake). */
function normalizeApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /\/api\/v\d+$/.test(trimmed) ? trimmed : `${trimmed}/api/v1`;
}

export const env = {
  apiUrl: normalizeApiUrl(process.env.NEXT_PUBLIC_API_URL ?? ""),
  /** "mock" serves data from services/mock until the NestJS API exists. */
  dataSource: (process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock") as "mock" | "api",
} as const;

export const useMocks = env.dataSource === "mock" || !env.apiUrl;
