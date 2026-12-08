import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { WindowQueryDto } from "../analytics/dto/analytics.dto";
import { AdminBusinessInsightsService } from "./admin-business-insights.service";
import { IsIn, IsUUID } from "class-validator";
import { PERMISSIONS } from "../common/constants/permissions";
import { AdminListsService } from "./admin-lists.service";
import { AdminWatchService } from "./admin-watch.service";
import { ListAppealsQueryDto, ListBusinessesQueryDto, ListListingsQueryDto, ListReportsQueryDto, ListReviewsQueryDto } from "./dto/admin-lists.dto";

class PersonOpenedDto {
  @IsIn(["followers", "saved"])
  kind: "followers" | "saved";

  @IsUUID()
  accountId: string;
}

@ApiTags("Admin lists")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin")
export class AdminListsController {
  constructor(
    private readonly lists: AdminListsService,
    private readonly watch: AdminWatchService,
    private readonly insights: AdminBusinessInsightsService,
  ) {}

  @Get("dashboard")
  @ApiOperation({ summary: "Home counters (no chart data)" })
  @ApiOkResponse({ description: "Open reports, appeals, support tickets, pending businesses, totals, reviews in CHECKING, open alerts, pending ban confirmations, CSAM flags (null unless Super Admin or CSAM Reviewer), queue valve state" })
  dashboard(@CurrentUser() me: Principal) {
    return this.lists.dashboard(me);
  }

  @Get("businesses")
  @Permissions(PERMISSIONS.BUSINESS_READ)
  @ApiOperation({ summary: "List businesses; filter by status, plan, category, date range; search" })
  @ApiOkResponse({ description: "Paginated businesses" })
  businesses(@Query() q: ListBusinessesQueryDto) {
    return this.lists.businesses(q);
  }

  @Get("listings")
  @Permissions(PERMISSIONS.LISTING_READ)
  @ApiOperation({ summary: "List listings; filter by status, kind, business, date range; search" })
  @ApiOkResponse({ description: "Paginated listings" })
  listings(@Query() q: ListListingsQueryDto) {
    return this.lists.listings(q);
  }

  @Get("reviews")
  @Permissions(PERMISSIONS.REVIEW_READ)
  @ApiOperation({ summary: "List reviews; filter by status, rating, business, listing, date range; search text" })
  @ApiOkResponse({ description: "Paginated reviews" })
  reviews(@Query() q: ListReviewsQueryDto) {
    return this.lists.reviews(q);
  }

  @Get("reports")
  @Permissions(PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "List reports; filter by status, target type, reason, date range" })
  @ApiOkResponse({ description: "Paginated reports" })
  reports(@Query() q: ListReportsQueryDto) {
    return this.lists.reports(q);
  }

  @Get("appeals")
  @Permissions(PERMISSIONS.APPEAL_READ)
  @ApiOperation({ summary: "List appeals; filter by status, target type, date range; search text" })
  @ApiOkResponse({ description: "Paginated appeals" })
  appeals(@Query() q: ListAppealsQueryDto) {
    return this.lists.appeals(q);
  }

  @Get("watch-list")
  @Permissions(PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "Live fraud patterns: repeated reports, review bursts, duplicate business names, failed sign-ins" })
  @ApiOkResponse({ description: "Array of { id, pattern, source, detectedAt, targetLabel, targetHref }, newest first" })
  watchList() {
    return this.watch.watchList();
  }

  @Get("businesses/:id/analytics")
  @Permissions(PERMISSIONS.BUSINESS_READ, PERMISSIONS.ANALYTICS_READ)
  @ApiOperation({ summary: "The numbers on one business: views, saves, followers, requests, items, comparison with similar" })
  @ApiOkResponse({ description: "Owner numbers, admin extras, items, comparison and daily series" })
  businessAnalytics(@Param("id", ParseUUIDPipe) id: string, @Query() q: WindowQueryDto) {
    return this.insights.analytics(id, q.window);
  }

  @Get("businesses/:id/followers")
  @Permissions(PERMISSIONS.BUSINESS_READ)
  @ApiOperation({ summary: "Followers of a business, newest first. Page 1 opens the list and is logged" })
  businessFollowers(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Query() q: PaginationQueryDto, @ClientInfo() client: ClientInfoValue) {
    return this.insights.people(me, id, "followers", q, client);
  }

  @Get("businesses/:id/saved-by")
  @Permissions(PERMISSIONS.BUSINESS_READ)
  @ApiOperation({ summary: "Accounts that saved a business, newest first. Page 1 opens the list and is logged" })
  businessSavedBy(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Query() q: PaginationQueryDto, @ClientInfo() client: ClientInfoValue) {
    return this.insights.people(me, id, "saved", q, client);
  }

  @Post("businesses/:id/people-opened")
  @HttpCode(200)
  @Permissions(PERMISSIONS.BUSINESS_READ)
  @ApiOperation({ summary: "Log that an admin opened one person from a follower or saved-by list" })
  personOpened(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PersonOpenedDto, @ClientInfo() client: ClientInfoValue) {
    return this.insights.openedPerson(me, id, dto.kind, dto.accountId, client);
  }
}
