import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { resolve } from "node:path";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import type { AppConfig } from "./config/configuration";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<ConfigService<AppConfig, true>>(ConfigService);
  app.useLogger(app.get(Logger));

  const isProd = config.get("nodeEnv", { infer: true }) === "production";

  app.set("trust proxy", 1);
  // Uploaded images are shown by the web apps on other origins, so they must not be "same-origin only".
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.useStaticAssets(resolve(config.get("uploads", { infer: true }).dir), { prefix: "/uploads", maxAge: "7d", index: false });
  // The public website is always allowed to call the API, so moving the site to a new domain cannot silently break sign-in
  // when CORS_ORIGINS still lists only the old address (the browser then reports a bare "Failed to fetch").
  const configured = config.get("cors", { infer: true }).origins;
  const frontend = config.get("frontend", { infer: true });
  const origins = configured.length ? Array.from(new Set([...configured, frontend.publicSiteUrl, frontend.adminUrl].map((o) => o.replace(/\/+$/, "")))) : [];
  app.enableCors({ origin: origins.length ? origins : !isProd, credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] });

  // /api/v1/... for every route except the health check, which stays at /health.
  app.setGlobalPrefix("api/v1", { exclude: ["health"] });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false } }));
  app.enableShutdownHooks();

  const doc = new DocumentBuilder()
    .setTitle("NAAMPATA API")
    .setDescription("REST API for the NAAMPATA website, web app and admin panel.")
    .setVersion("1.0")
    .addBearerAuth({ type: "http", scheme: "bearer", bearerFormat: "JWT" })
    .build();
  SwaggerModule.setup("api/docs", app, SwaggerModule.createDocument(app, doc), { swaggerOptions: { persistAuthorization: true } });

  if (!config.get("adminLock", { infer: true }).require2fa) {
    app.get(Logger).warn("Admin two-step sign-in is OFF: turn ADMIN_2FA_REQUIRED=true before launch");
  }
  if (isProd && !configured.length) app.get(Logger).warn("CORS_ORIGINS is empty in production: browsers calling the API directly will be blocked. Set it to https://naampata.com (and the admin URL).");

  const port = config.get("port", { infer: true });
  await app.listen(port);
  app.get(Logger).log(`NAAMPATA API listening on :${port} (docs at /api/docs)`);
}

void bootstrap();
