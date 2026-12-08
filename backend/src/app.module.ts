import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import configuration, { AppConfig } from "./config/configuration";
import { validationSchema } from "./config/validation";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter";
import { ResponseInterceptor } from "./common/interceptors/response.interceptor";
import { AudienceGuard, JwtAuthGuard, PermissionsGuard, RolesGuard } from "./common/guards";
import { PrismaModule } from "./prisma/prisma.module";
import { GeoModule } from "./common/geo/shown-point.service";
import { AuditModule } from "./audit/audit.module";
import { EmailModule } from "./email/email.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { HealthModule } from "./health/health.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { BusinessesModule } from "./businesses/businesses.module";
import { UploadsModule } from "./uploads/uploads.module";
import { ListingsModule } from "./listings/listings.module";
import { SearchModule } from "./search/search.module";
import { ReviewsModule } from "./reviews/reviews.module";
import { ReportsModule } from "./reports/reports.module";
import { AppealsModule } from "./appeals/appeals.module";
import { CsamModule } from "./csam/csam.module";
import { AffiliatesModule } from "./affiliates/affiliates.module";
import { AdminModule } from "./admin/admin.module";
import { RolesModule } from "./roles/roles.module";
import { PermissionsModule } from "./permissions/permissions.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { AlertsModule } from "./alerts/alerts.module";
import { MarketingModule } from "./marketing/marketing.module";
import { PlacesModule } from "./places/places.module";
import { SupportModule } from "./support/support.module";
import { SettingsModule } from "./settings/settings.module";
import { CatalogModule } from "./catalog/catalog.module";
import { SystemModule } from "./system/system.module";
import { RequestsModule } from "./requests/requests.module";
import { EngagementModule } from "./engagement/engagement.module";
import { ChatsModule } from "./chats/chats.module";
import { StorePricesModule } from "./store-prices/store-prices.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration], validationSchema, validationOptions: { abortEarly: false } }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => ({
        pinoHttp: {
          level: config.get("logLevel", { infer: true }),
          // Structured JSON in production; readable lines in development. Secrets never reach the log.
          transport: config.get("nodeEnv", { infer: true }) === "development" ? { target: "pino-pretty", options: { singleLine: true } } : undefined,
          redact: ["req.headers.authorization", "req.headers.cookie", "req.body.password", "req.body.currentPassword", "req.body.newPassword", "req.body.refreshToken", "req.body.code"],
          autoLogging: { ignore: (req) => req.url === "/health" },
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const t = config.get("throttle", { infer: true });
        return [{ ttl: t.ttlSeconds * 1000, limit: t.limit }];
      },
    }),
    PrismaModule,
    GeoModule,
    AuditModule,
    EmailModule,
    NotificationsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    BusinessesModule,
    UploadsModule,
    ListingsModule,
    SearchModule,
    ReviewsModule,
    ReportsModule,
    AppealsModule,
    AdminModule,
    RolesModule,
    PermissionsModule,
    AnalyticsModule,
    AlertsModule,
    MarketingModule,
    PlacesModule,
    SupportModule,
    SettingsModule,
    CatalogModule,
    SystemModule,
    RequestsModule,
    EngagementModule,
    ChatsModule,
    StorePricesModule,
    CsamModule,
    AffiliatesModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    // Order matters: rate limit, authenticate, audience, roles, permissions.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AudienceGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
