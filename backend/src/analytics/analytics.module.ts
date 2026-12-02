import { Global, Module } from "@nestjs/common";
import { AnalyticsController } from "./analytics.controller";
import { AnalyticsSectionsService } from "./analytics-sections.service";
import { PassiveReportsService } from "./passive-reports.service";
import { AnalyticsService } from "./analytics.service";

@Global()
@Module({ controllers: [AnalyticsController], providers: [AnalyticsService, AnalyticsSectionsService, PassiveReportsService], exports: [AnalyticsService] })
export class AnalyticsModule {}
