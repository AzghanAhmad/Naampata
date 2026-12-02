import { Module } from "@nestjs/common";
import { AdminListsController } from "./admin-lists.controller";
import { AdminListsService } from "./admin-lists.service";
import { AdminBusinessInsightsService } from "./admin-business-insights.service";
import { AdminWatchService } from "./admin-watch.service";
import { AdminPeopleController } from "./admin-people.controller";
import { AdminPeopleService } from "./admin-people.service";
import { AdminUsersController } from "./admin-users.controller";
import { AdminUsersService } from "./admin-users.service";

@Module({
  controllers: [AdminPeopleController, AdminUsersController, AdminListsController],
  providers: [AdminBusinessInsightsService, AdminWatchService, AdminPeopleService, AdminUsersService, AdminListsService],
  exports: [AdminPeopleService, AdminUsersService],
})
export class AdminModule {}
