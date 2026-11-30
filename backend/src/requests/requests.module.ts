import { Module } from "@nestjs/common";
import { BusinessesModule } from "../businesses/businesses.module";
import { RequestsController } from "./requests.controller";
import { RequestsService } from "./requests.service";

@Module({ imports: [BusinessesModule], controllers: [RequestsController], providers: [RequestsService] })
export class RequestsModule {}
