import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions, Public, Roles } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { ReasonRequiredDto } from "../common/dto/reason.dto";
import { CampaignReportQueryDto, CreateCampaignDto, SendCampaignDto, UnsubscribeDto, UpdateCampaignDto } from "./dto/marketing.dto";
import { MarketingService } from "./marketing.service";

@ApiTags("Marketing")
@ApiBearerAuth()
@Controller("marketing")
@Audience("ADMIN")
@Permissions(PERMISSIONS.MARKETING_MANAGE)
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  @Get("campaigns")
  @ApiOperation({ summary: "News emails, newest first" })
  @ApiResponse({ status: 200, description: "Paginated campaigns." })
  list(@Query() query: CampaignReportQueryDto) {
    return this.marketing.list(query);
  }

  @Post("campaigns")
  @ApiOperation({ summary: "Write a news email (starts as Draft)" })
  @ApiResponse({ status: 201, description: "The draft." })
  create(@CurrentUser() admin: Principal, @Body() dto: CreateCampaignDto) {
    return this.marketing.create(admin, dto);
  }

  @Get("campaigns/:id")
  @ApiOperation({ summary: "One news email" })
  @ApiResponse({ status: 200, description: "The campaign." })
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.marketing.get(id);
  }

  @Patch("campaigns/:id")
  @ApiOperation({ summary: "Edit a draft. Editing a Tested draft returns it to Draft." })
  @ApiResponse({ status: 200, description: "The updated draft." })
  update(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateCampaignDto) {
    return this.marketing.update(admin, id, dto);
  }

  @Post("campaigns/:id/test")
  @ApiOperation({ summary: "Send a test to my own address and mark the email Tested" })
  @ApiResponse({ status: 201, description: "Test sent." })
  test(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.marketing.test(admin, id);
  }

  @Post("campaigns/:id/preview")
  @ApiOperation({ summary: "Estimated recipients and the text with the automatic footer" })
  @ApiResponse({ status: 201, description: "Preview." })
  preview(@Param("id", ParseUUIDPipe) id: string) {
    return this.marketing.preview(id);
  }

  @Post("campaigns/:id/send")
  @ApiOperation({ summary: "Send a Tested email after the second confirmation" })
  @ApiResponse({ status: 201, description: "Sending started." })
  @ApiResponse({ status: 409, description: "Not tested, paused, nobody to send to, or the count changed." })
  send(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SendCampaignDto, @ClientInfo() client: ClientInfoValue) {
    return this.marketing.send(admin, id, dto, client);
  }

  @Post("pause")
  @Roles("SUPER_ADMIN")
  @ApiOperation({ summary: "Emergency switch: pause all marketing email" })
  @ApiResponse({ status: 201, description: "Paused." })
  pause(@CurrentUser() admin: Principal, @Body() dto: ReasonRequiredDto, @ClientInfo() client: ClientInfoValue) {
    return this.marketing.pause(admin, dto.reason, client);
  }

  @Post("restart")
  @Roles("SUPER_ADMIN")
  @ApiOperation({ summary: "Restart marketing email after a pause" })
  @ApiResponse({ status: 201, description: "Restarted." })
  restart(@CurrentUser() admin: Principal, @Body() dto: ReasonRequiredDto, @ClientInfo() client: ClientInfoValue) {
    return this.marketing.restart(admin, dto.reason, client);
  }

  @Get("report")
  @ApiOperation({ summary: "Totals per news email: sent, failed, skipped. No person-level data." })
  @ApiResponse({ status: 200, description: "Paginated totals." })
  report(@Query() query: CampaignReportQueryDto) {
    return this.marketing.report(query);
  }
}

@ApiTags("Marketing")
@Controller("marketing/unsubscribe")
export class UnsubscribeController {
  constructor(private readonly marketing: MarketingService) {}

  @Post()
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "One-click unsubscribe from news email using the signed token" })
  @ApiResponse({ status: 201, description: "Unsubscribed." })
  unsubscribe(@Body() dto: UnsubscribeDto) {
    return this.marketing.unsubscribe(dto.token);
  }
}
