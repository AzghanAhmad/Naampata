import * as Joi from "joi";

/** Fails fast at start-up when a required variable is missing or malformed. */
export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid("development", "test", "production").default("development"),
  PORT: Joi.number().port().default(4000),
  LOG_LEVEL: Joi.string().valid("fatal", "error", "warn", "info", "debug", "trace", "silent").default("info"),

  DATABASE_URL: Joi.string().uri({ scheme: ["postgres", "postgresql"] }).required(),

  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default("30d"),

  CORS_ORIGINS: Joi.string().allow("").default(""),
  PUBLIC_SITE_URL: Joi.string().uri().allow("").default(""),
  FRONTEND_USER_URL: Joi.string().uri().default("http://localhost:3000"),
  FRONTEND_ADMIN_URL: Joi.string().uri().default("http://localhost:3001"),

  THROTTLE_TTL_SECONDS: Joi.number().integer().min(1).default(60),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(120),

  ADMIN_LOCK_ATTEMPTS: Joi.number().integer().min(1).default(5),
  ADMIN_LOCK_WINDOW_MINUTES: Joi.number().integer().min(1).default(15),
  ADMIN_LOCK_MINUTES: Joi.number().integer().min(1).default(30),
  ADMIN_2FA_REQUIRED: Joi.boolean().default(false),
  ADMIN_TOTP_ISSUER: Joi.string().default("NAAMPATA Admin"),

  SEARCH_PROVIDER: Joi.string().valid("database", "google", "opensearch").default("database"),
  GOOGLE_API_KEY: Joi.string().allow("").default(""),
  GOOGLE_CLIENT_ID: Joi.string().allow("").default(""),
  APPLE_CLIENT_ID: Joi.string().allow("").default(""),
  GOOGLE_SEARCH_ENGINE_ID: Joi.string().allow("").default(""),
  OPENSEARCH_URL: Joi.string().allow("").default(""),

  EMAIL_PROVIDER: Joi.string().valid("", "brevo", "resend", "ses", "smtp", "console").default(""),
  EMAIL_API_KEY: Joi.string().allow("").default(""),
  EMAIL_HOST: Joi.string().allow("").default(""),
  EMAIL_PORT: Joi.number().port().default(587),
  EMAIL_SECURE: Joi.boolean().default(false),
  EMAIL_USER: Joi.string().allow("").default(""),
  EMAIL_PASSWORD: Joi.string().allow("").default(""),
  SUPPORT_EMAIL: Joi.string().email().allow("").default(""),
  EMAIL_REPLY_TO: Joi.string().allow("").default("support@naampata.com"),
  AWS_REGION: Joi.string().allow("").default(""),
  AWS_ACCESS_KEY_ID: Joi.string().allow("").default(""),
  AWS_SECRET_ACCESS_KEY: Joi.string().allow("").default(""),
  EMAIL_FROM: Joi.string().default("NAAMPATA <no-reply@naampata.test>"),

  SEED_ADMIN_EMAIL: Joi.string().email().allow("").default(""),
  SEED_ADMIN_PASSWORD: Joi.string().allow("").default(""),
  SEED_ADMIN_NAME: Joi.string().default("Super Admin"),
}).unknown(true);
