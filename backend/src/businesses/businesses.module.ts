import { Module } from "@nestjs/common";
import { ResponseMetricsModule } from "../chats/response-metrics.module";
import { BusinessAccessService } from "./business-access.service";
import { BusinessMediaService } from "./business-media.service";
import { BusinessMembersService } from "./business-members.service";
import { BusinessModerationService } from "./business-moderation.service";
import { BusinessStatsController } from "./business-stats.controller";
import { BusinessStatsService } from "./business-stats.service";
import { BusinessesController } from "./businesses.controller";
import { BusinessesService } from "./businesses.service";
import { AdminPhoneReportsController } from "./admin-phone-reports.controller";
import { PhoneReportsService } from "./phone-reports.service";
import { CategoriesController } from "./categories.controller";
import { CategoriesService } from "./categories.service";

/** PrismaService, AuditService, NotificationsService and AnalyticsService come from global modules. */
@Module({
  imports: [ResponseMetricsModule],
  controllers: [BusinessesController, AdminPhoneReportsController, BusinessStatsController, CategoriesController],
  providers: [BusinessesService, BusinessModerationService, BusinessMembersService, BusinessMediaService, BusinessStatsService, BusinessAccessService, CategoriesService, PhoneReportsService],
  exports: [BusinessAccessService, CategoriesService, PhoneReportsService],
})
export class BusinessesModule {}
