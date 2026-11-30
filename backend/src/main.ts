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
  const origins = config.get("cors", { infer: true }).origins;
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

  const port = config.get("port", { infer: true });
  await app.listen(port);
  app.get(Logger).log(`NAAMPATA API listening on :${port} (docs at /api/docs)`);
}

void bootstrap();
