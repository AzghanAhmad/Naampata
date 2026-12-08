import { Module } from "@nestjs/common";
import { CsamModule } from "../csam/csam.module";
import { ReportsController } from "./reports.controller";
import { ReportContextService } from "./report-context.service";
import { ReportsService } from "./reports.service";

@Module({
  imports: [CsamModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportContextService],
  exports: [ReportsService],
})
export class ReportsModule {}
