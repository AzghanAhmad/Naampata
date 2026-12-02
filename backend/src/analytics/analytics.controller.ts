import { Body, Controller, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PERMISSIONS } from "../common/constants/permissions";
import { AnalyticsSectionsService } from "./analytics-sections.service";
import { AnalyticsService } from "./analytics.service";
import { PassiveReportsService } from "./passive-reports.service";
import { PassiveActionDto } from "./dto/passive-action.dto";
import { TimeseriesQueryDto, WindowQueryDto } from "./dto/analytics.dto";

@ApiTags("Admin analytics")
@ApiBearerAuth()
@Audience("ADMIN")
@Permissions(PERMISSIONS.ANALYTICS_READ)
@Controller("admin/analytics")
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly sections: AnalyticsSectionsService,
    private readonly passive: PassiveReportsService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Analytics overview (same as /overview)" })
  @ApiOkResponse({ description: "Totals and change against the previous window" })
  root(@Query() q: WindowQueryDto) {
    return this.analytics.overview(q.window);
  }

  @Get("overview")
  @ApiOperation({ summary: "Totals and deltas: users, businesses, listings, searches, views, reviews, reports" })
  @ApiOkResponse({ description: "Totals and change against the previous window" })
  overview(@Query() q: WindowQueryDto) {
    return this.analytics.overview(q.window);
  }

  @Get("timeseries")
  @ApiOperation({ summary: "Daily counts for one metric. Days under 5 show \"fewer than 5\"" })
  @ApiOkResponse({ description: "One point per day in the window" })
  timeseries(@Query() q: TimeseriesQueryDto) {
    return this.analytics.timeseries(q.metric, q.window);
  }

  @Get("top-searches")
  @ApiOperation({ summary: "Most frequent search terms" })
  @ApiOkResponse({ description: "Search terms with counts (below 5 shown as \"fewer than 5\")" })
  topSearches(@Query() q: WindowQueryDto) {
    return this.analytics.topSearches(q.window);
  }

  @Get("zero-result-searches")
  @ApiOperation({ summary: "Search terms that returned nothing" })
  @ApiOkResponse({ description: "Search terms with counts (below 5 shown as \"fewer than 5\")" })
  zeroResult(@Query() q: WindowQueryDto) {
    return this.analytics.zeroResultSearches(q.window);
  }

  @Get("demand-supply")
  @ApiOperation({ summary: "Searches versus live businesses per city and category" })
  @ApiOkResponse({ description: "Rows per city and category; search counts below 5 shown as \"fewer than 5\"" })
  demandSupply(@Query() q: WindowQueryDto) {
    return this.analytics.demandSupply(q.window);
  }

  @Get("sections/:id")
  @ApiOperation({ summary: "One dashboard report computed from the platform tables (queue health, fraud, offers, events, requests, chat ...)" })
  @ApiOkResponse({ description: "{ id, generatedAt, tiles[], bars?, tables?, note }" })
  section(@Param("id") id: string, @Query() q: WindowQueryDto) {
    return this.sections.section(id, q.window);
  }

  @Get("passive/:slug")
  @ApiOperation({ summary: "A passive report (typed languages, same-name listings, unsorted and new product names)" })
  passiveReport(@Param("slug") slug: string) {
    return this.passive.get(slug);
  }

  @Post("passive-actions")
  @HttpCode(200)
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "One list action from a passive report row: add a typed language, or remove a product suggestion (logged)" })
  passiveAction(@CurrentUser() me: Principal, @Body() dto: PassiveActionDto, @ClientInfo() client: ClientInfoValue) {
    return this.passive.rowAction(me, dto, client);
  }
}
