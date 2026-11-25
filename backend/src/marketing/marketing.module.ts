import { Module } from "@nestjs/common";
import { SettingsModule } from "../settings/settings.module";
import { MarketingController, UnsubscribeController } from "./marketing.controller";
import { MarketingService } from "./marketing.service";

@Module({
  imports: [SettingsModule],
  controllers: [MarketingController, UnsubscribeController],
  providers: [MarketingService],
  exports: [MarketingService],
})
export class MarketingModule {}
