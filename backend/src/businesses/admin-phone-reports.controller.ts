import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { PhoneDecisionDto } from "./dto/misc.dto";
import { normalizeNumber } from "./phone-reports";
import { PhoneReportsService } from "./phone-reports.service";

@ApiTags("Admin phone reports")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/phone-reports")
export class AdminPhoneReportsController {
  constructor(private readonly reports: PhoneReportsService) {}

  @Get()
  @Permissions(PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "Reported listing numbers with counts, reasons and status" })
  @ApiOkResponse({ description: "{ items, rule }" })
  list() {
    return this.reports.adminList();
  }

  @Post("decision")
  @HttpCode(200)
  @Permissions(PERMISSIONS.REPORT_RESOLVE)
  @ApiOperation({ summary: "Restore a hidden number, or keep it hidden (reason required, audited, owner notified)" })
  decide(@CurrentUser() admin: Principal, @Body() dto: PhoneDecisionDto, @ClientInfo() client: ClientInfoValue) {
    return this.reports.decide(dto.businessId, normalizeNumber(dto.number) ?? dto.number, dto.decision, dto.reason, admin, client.ipAddress, client.userAgent);
  }
}
