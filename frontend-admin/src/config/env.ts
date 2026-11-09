/** Public, non-secret configuration only. Provider secrets live on the backend (Technical Stack 6.8). */
export const env = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "",
  /** "mock" serves data from services/mock until the NestJS API exists. */
  dataSource: (process.env.NEXT_PUBLIC_DATA_SOURCE ?? "mock") as "mock" | "api",
} as const;

export const useMocks = env.dataSource === "mock" || !env.apiUrl;
