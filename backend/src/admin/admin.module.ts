import { Module } from "@nestjs/common";
import { AdminListsController } from "./admin-lists.controller";
import { AdminListsService } from "./admin-lists.service";
import { AdminBusinessInsightsService } from "./admin-business-insights.service";
import { AdminWatchService } from "./admin-watch.service";
import { AdminPeopleController } from "./admin-people.controller";
import { AdminPeopleService } from "./admin-people.service";
import { AdminUsersController } from "./admin-users.controller";
import { AdminRecordToolsController } from "./admin-record-tools.controller";
import { AdminRecordToolsService } from "./admin-record-tools.service";
import { AdminUsersService } from "./admin-users.service";
import { AdminAccountService } from "./admin-account.service";

@Module({
  controllers: [AdminPeopleController, AdminUsersController, AdminListsController, AdminRecordToolsController],
  providers: [AdminBusinessInsightsService, AdminWatchService, AdminPeopleService, AdminUsersService, AdminAccountService, AdminListsService, AdminRecordToolsService],
  exports: [AdminPeopleService, AdminUsersService],
})
export class AdminModule {}
