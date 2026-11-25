import { Module } from "@nestjs/common";
import { AnalyticsModule } from "../analytics/analytics.module";
import { ReportsModule } from "../reports/reports.module";
import { SettingsModule } from "../settings/settings.module";
import { ContentFilterService } from "./content-filter.service";
import { ReviewsController } from "./reviews.controller";
import { ReviewsService } from "./reviews.service";

@Module({
  imports: [ReportsModule, SettingsModule, AnalyticsModule],
  controllers: [ReviewsController],
  providers: [ReviewsService, ContentFilterService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
