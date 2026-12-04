import { Module } from "@nestjs/common";
import { BusinessesModule } from "../businesses/businesses.module";
import { AdminRequestsController } from "./admin-requests.controller";
import { RequestsController } from "./requests.controller";
import { RequestsService } from "./requests.service";

@Module({ imports: [BusinessesModule], controllers: [RequestsController, AdminRequestsController], providers: [RequestsService] })
export class RequestsModule {}
