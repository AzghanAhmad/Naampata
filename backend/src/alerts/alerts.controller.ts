import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { AlertsService } from "./alerts.service";
import { ListAlertsQueryDto, UpdateAlertRuleDto } from "./dto/alerts.dto";

@ApiTags("Alerts")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("alerts")
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  @Permissions(PERMISSIONS.ALERTS_READ)
  @ApiOperation({ summary: "Alerts, newest first; filter by status and severity" })
  @ApiOkResponse({ description: "Paginated alerts" })
  list(@Query() query: ListAlertsQueryDto) {
    return this.alerts.list(query);
  }

  @Get("rules")
  @Permissions(PERMISSIONS.ALERTS_READ)
  @ApiOperation({ summary: "Alert rules with their thresholds" })
  @ApiOkResponse({ description: "All alert rules" })
  rules() {
    return this.alerts.listRules();
  }

  @Patch("rules/:id")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Change an alert rule's threshold, severity or enabled flag" })
  @ApiResponse({ status: 200, description: "Rule updated" })
  @ApiResponse({ status: 404, description: "Rule not found" })
  updateRule(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateAlertRuleDto, @ClientInfo() client: ClientInfoValue) {
    return this.alerts.updateRule(me, id, dto, client);
  }

  @Patch(":id/acknowledge")
  @Permissions(PERMISSIONS.ALERTS_ACKNOWLEDGE)
  @ApiOperation({ summary: "Acknowledge an alert (logged)" })
  @ApiResponse({ status: 200, description: "Alert acknowledged" })
  @ApiResponse({ status: 404, description: "Alert not found" })
  acknowledge(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @ClientInfo() client: ClientInfoValue) {
    return this.alerts.acknowledge(me, id, client);
  }
}
