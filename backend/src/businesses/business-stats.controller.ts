import { Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, CurrentUser, OptionalAuth } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { BusinessStatsService, type StatsWindow } from "./business-stats.service";

@ApiTags("Businesses")
@ApiBearerAuth()
@Controller("businesses")
export class BusinessStatsController {
  constructor(private readonly stats: BusinessStatsService) {}

  @Post(":id/views")
  @HttpCode(200)
  @OptionalAuth()
  @ApiOperation({ summary: "Count one view of a public business page (called by the browser; staff and repeat visits are not counted)" })
  @ApiResponse({ status: 200, description: "{ recorded }" })
  view(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal | undefined, @Headers("x-viewer-key") viewerKey?: string) {
    return this.stats.recordView(id, user, viewerKey);
  }

  @Get(":id/stats")
  @Audience("USER")
  @ApiOperation({ summary: "Page views for the business's own team" })
  @ApiQuery({ name: "window", enum: ["7d", "30d", "all"], required: false })
  @ApiResponse({ status: 200, description: "{ window, views, visitors, saves, shares, contacts }" })
  get(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Query("window") window?: string) {
    const w: StatsWindow = window === "7d" || window === "all" ? window : "30d";
    return this.stats.stats(id, user, w);
  }
}
