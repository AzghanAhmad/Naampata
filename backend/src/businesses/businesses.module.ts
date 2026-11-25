import { Module } from "@nestjs/common";
import { BusinessAccessService } from "./business-access.service";
import { BusinessMediaService } from "./business-media.service";
import { BusinessMembersService } from "./business-members.service";
import { BusinessModerationService } from "./business-moderation.service";
import { BusinessesController } from "./businesses.controller";
import { BusinessesService } from "./businesses.service";
import { CategoriesController } from "./categories.controller";
import { CategoriesService } from "./categories.service";

/** PrismaService, AuditService, NotificationsService and AnalyticsService come from global modules. */
@Module({
  controllers: [BusinessesController, CategoriesController],
  providers: [BusinessesService, BusinessModerationService, BusinessMembersService, BusinessMediaService, BusinessAccessService, CategoriesService],
  exports: [BusinessAccessService, CategoriesService],
})
export class BusinessesModule {}
