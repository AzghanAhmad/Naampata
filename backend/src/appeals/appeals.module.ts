import { Module } from "@nestjs/common";
import { SettingsModule } from "../settings/settings.module";
import { AppealsController } from "./appeals.controller";
import { AppealsService } from "./appeals.service";

@Module({
  imports: [SettingsModule],
  controllers: [AppealsController],
  providers: [AppealsService],
  exports: [AppealsService],
})
export class AppealsModule {}
