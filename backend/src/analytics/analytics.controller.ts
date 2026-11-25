import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import { AnalyticsService } from "./analytics.service";
import { TimeseriesQueryDto, WindowQueryDto } from "./dto/analytics.dto";

@ApiTags("Admin analytics")
@ApiBearerAuth()
@Audience("ADMIN")
@Permissions(PERMISSIONS.ANALYTICS_READ)
@Controller("admin/analytics")
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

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
}
