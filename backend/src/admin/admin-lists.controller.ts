import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import { AdminListsService } from "./admin-lists.service";
import { AdminWatchService } from "./admin-watch.service";
import { ListAppealsQueryDto, ListBusinessesQueryDto, ListListingsQueryDto, ListReportsQueryDto, ListReviewsQueryDto } from "./dto/admin-lists.dto";

@ApiTags("Admin lists")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin")
export class AdminListsController {
  constructor(private readonly lists: AdminListsService, private readonly watch: AdminWatchService) {}

  @Get("dashboard")
  @ApiOperation({ summary: "Home counters (no chart data)" })
  @ApiOkResponse({ description: "Open reports, appeals, support tickets, pending businesses, totals, reviews in CHECKING, open alerts" })
  dashboard() {
    return this.lists.dashboard();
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
}
