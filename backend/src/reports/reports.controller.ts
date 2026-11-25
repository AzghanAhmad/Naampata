import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, OptionalAuth, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CreateReportDto, ListReportsQueryDto, ReportActionDto, UpdateReportDto } from "./dto/reports.dto";
import { ReportsService } from "./reports.service";

@ApiTags("Reports")
@ApiBearerAuth()
@Controller("reports")
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @OptionalAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Report a business, item, review or account (guests may report)" })
  @ApiResponse({ status: 201, description: "Report created." })
  @ApiResponse({ status: 409, description: "You already have an open report on this." })
  create(@CurrentUser() user: Principal | undefined, @Body() dto: CreateReportDto) {
    return this.reports.create(user, dto);
  }

  @Get()
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "Report queue, oldest first by default" })
  @ApiResponse({ status: 200, description: "Paginated reports." })
  list(@Query() query: ListReportsQueryDto) {
    return this.reports.list(query);
  }

  @Get(":id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "One report with its action history and a preview of the target" })
  @ApiResponse({ status: 200, description: "The report." })
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.reports.get(id);
  }

  @Patch(":id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.REPORT_RESOLVE)
  @ApiOperation({ summary: "Assign a report to me or start its review" })
  @ApiResponse({ status: 200, description: "Updated report." })
  @ApiResponse({ status: 409, description: "Status change not allowed." })
  update(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateReportDto, @ClientInfo() client: ClientInfoValue) {
    return this.reports.update(admin, id, dto, client);
  }

  @Post(":id/actions")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.REPORT_RESOLVE)
  @ApiOperation({ summary: "Decide one report: clear, remove, restore, record violation or escalate" })
  @ApiResponse({ status: 201, description: "New report and target status." })
  @ApiResponse({ status: 409, description: "Action not allowed in the current state." })
  act(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReportActionDto, @ClientInfo() client: ClientInfoValue) {
    return this.reports.act(admin, id, dto, client);
  }
}
