/** Typed view of the environment. Read it with `ConfigService<AppConfig, true>`; never use process.env elsewhere. */
export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  logLevel: string;
  databaseUrl: string;
  jwt: { accessSecret: string; refreshSecret: string; accessExpiresIn: string; refreshExpiresIn: string };
  cors: { origins: string[] };
  /** publicSiteUrl is the one address every email link uses (PUBLIC_SITE_URL); userUrl is kept as the same value for older callers. */
  frontend: { publicSiteUrl: string; userUrl: string; adminUrl: string };
  throttle: { ttlSeconds: number; limit: number };
  adminLock: { attempts: number; windowMinutes: number; lockMinutes: number; totpIssuer: string; require2fa: boolean };
  search: { provider: "database" | "google" | "opensearch"; googleApiKey: string; googleEngineId: string; opensearchUrl: string };
  uploads: { dir: string; publicBase: string; cloudinary: { cloudName: string; apiKey: string; apiSecret: string; folder: string } };
  google: { clientId: string };
  apple: { clientId: string };
  support: { email: string };
  email: { provider: "" | "brevo" | "resend" | "ses" | "smtp" | "console"; apiKey: string; host: string; port: number; secure: boolean; user: string; password: string; from: string; replyTo: string; aws: { region: string; accessKeyId: string; secretAccessKey: string } };
}

/** The public website address used in every email link. PUBLIC_SITE_URL wins; production falls back to https://naampata.com, never to a hosting-provider URL. */
export function resolvePublicSiteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const set = env.PUBLIC_SITE_URL?.trim();
  const url = set || (env.NODE_ENV === "production" ? "https://naampata.com" : env.FRONTEND_USER_URL?.trim() || "http://localhost:3000");
  return url.replace(/\/+$/, "");
}

const publicSiteUrl = () => resolvePublicSiteUrl();

export default (): AppConfig => ({
  nodeEnv: (process.env.NODE_ENV as AppConfig["nodeEnv"]) ?? "development",
  port: Number(process.env.PORT ?? 4000),
  logLevel: process.env.LOG_LEVEL ?? "info",
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? "",
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? "",
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? "30d",
  },
  cors: {
    origins: (process.env.CORS_ORIGINS ?? "")
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean),
  },
  frontend: {
    publicSiteUrl: publicSiteUrl(),
    userUrl: publicSiteUrl(),
    adminUrl: process.env.FRONTEND_ADMIN_URL ?? "http://localhost:3001",
  },
  throttle: { ttlSeconds: Number(process.env.THROTTLE_TTL_SECONDS ?? 60), limit: Number(process.env.THROTTLE_LIMIT ?? 120) },
  adminLock: {
    attempts: Number(process.env.ADMIN_LOCK_ATTEMPTS ?? 5),
    windowMinutes: Number(process.env.ADMIN_LOCK_WINDOW_MINUTES ?? 15),
    lockMinutes: Number(process.env.ADMIN_LOCK_MINUTES ?? 30),
    totpIssuer: process.env.ADMIN_TOTP_ISSUER ?? "NAAMPATA Admin",
    require2fa: process.env.ADMIN_2FA_REQUIRED === "true",
  },
  search: {
    provider: (process.env.SEARCH_PROVIDER as AppConfig["search"]["provider"]) ?? "database",
    googleApiKey: process.env.GOOGLE_API_KEY ?? "",
    googleEngineId: process.env.GOOGLE_SEARCH_ENGINE_ID ?? "",
    opensearchUrl: process.env.OPENSEARCH_URL ?? "",
  },
  google: { clientId: process.env.GOOGLE_CLIENT_ID ?? "" },
  apple: { clientId: process.env.APPLE_CLIENT_ID ?? "" },
  uploads: {
    dir: process.env.UPLOAD_DIR ?? "./uploads",
    publicBase: process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.PORT ?? 4000}`,
    // When all three Cloudinary values are set, images go to Cloudinary instead of the local disk.
    cloudinary: {
      cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
      apiKey: process.env.CLOUDINARY_API_KEY ?? "",
      apiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
      folder: process.env.CLOUDINARY_FOLDER ?? "naampata",
    },
  },
  support: { email: process.env.SUPPORT_EMAIL ?? "" },
  email: {
    provider: (process.env.EMAIL_PROVIDER ?? "") as AppConfig["email"]["provider"],
    apiKey: process.env.EMAIL_API_KEY ?? "",
    host: process.env.EMAIL_HOST ?? "",
    port: Number(process.env.EMAIL_PORT ?? 587),
    secure: process.env.EMAIL_SECURE === "true",
    user: process.env.EMAIL_USER ?? "",
    password: process.env.EMAIL_PASSWORD ?? "",
    from: process.env.EMAIL_FROM ?? "NAAMPATA <no-reply@naampata.test>",
    replyTo: process.env.EMAIL_REPLY_TO || "support@naampata.com",
    aws: { region: process.env.AWS_REGION ?? "", accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "" },
  },
});
