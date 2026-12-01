import { Module } from "@nestjs/common";
import { BusinessesModule } from "../businesses/businesses.module";
import { EngagementController } from "./engagement.controller";
import { EngagementService } from "./engagement.service";

@Module({ imports: [BusinessesModule], controllers: [EngagementController], providers: [EngagementService], exports: [EngagementService] })
export class EngagementModule {}
