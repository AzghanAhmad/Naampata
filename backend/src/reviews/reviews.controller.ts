import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, OptionalAuth, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CreateReviewDto, ListReviewsQueryDto, ModerateReviewDto, MyReviewsQueryDto, ReportReviewDto, ReviewReplyDto, UpdateReviewDto } from "./dto/reviews.dto";
import { OpenLogService } from "../audit/open-log.service";
import { ReviewsService } from "./reviews.service";

@ApiTags("Reviews")
@ApiBearerAuth()
@Controller("reviews")
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly opens: OpenLogService,
  ) {}

  @Post()
  @Audience("USER")
  @ApiOperation({ summary: "Write a review of a business or an item" })
  @ApiResponse({ status: 201, description: "Review created (Published, or Checking when the word filter holds it)." })
  @ApiResponse({ status: 409, description: "Already reviewed." })
  create(@CurrentUser() user: Principal, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user, dto);
  }

  @Get()
  @OptionalAuth()
  @ApiOperation({ summary: "List published reviews (public)" })
  @ApiResponse({ status: 200, description: "Paginated reviews with reply, helpful count and markedHelpful." })
  list(@Query() query: ListReviewsQueryDto, @CurrentUser() user?: Principal) {
    return this.reviews.list(query, user?.type === "USER" ? user.id : undefined);
  }

  @Get("mine")
  @Audience("USER")
  @ApiOperation({ summary: "My reviews with their state" })
  @ApiResponse({ status: 200, description: "Paginated reviews." })
  mine(@CurrentUser() user: Principal, @Query() query: MyReviewsQueryDto) {
    return this.reviews.mine(user, query);
  }

  @Get(":id")
  @OptionalAuth()
  @ApiOperation({ summary: "One review (unpublished ones only for the author or an admin)" })
  @ApiResponse({ status: 200, description: "The review." })
  async getOne(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user?: Principal, @ClientInfo() client?: ClientInfoValue) {
    const review = await this.reviews.getOne(id, user);
    // A review is an item too: an admin opening it is logged as ITEM_OPENED (repeats within 60 s collapse).
    if (user?.type === "ADMIN") await this.opens.logOpen(user, "ITEM_OPENED", "Review", id, client);
    return review;
  }

  @Patch(":id")
  @Audience("USER")
  @ApiOperation({ summary: "Edit my review within the edit window" })
  @ApiResponse({ status: 200, description: "Updated review." })
  @ApiResponse({ status: 403, description: "Edit window closed." })
  update(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateReviewDto) {
    return this.reviews.update(user, id, dto);
  }

  @Delete(":id")
  @Audience("USER")
  @ApiOperation({ summary: "Delete my review" })
  @ApiResponse({ status: 200, description: "Review deleted." })
  remove(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.reviews.remove(user, id);
  }

  @Post(":id/reply")
  @Audience("USER")
  @ApiOperation({ summary: "Business owner or manager replies once to a review" })
  @ApiResponse({ status: 201, description: "Reply created." })
  reply(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReviewReplyDto) {
    return this.reviews.reply(user, id, dto.body, false);
  }

  @Patch(":id/reply")
  @Audience("USER")
  @ApiOperation({ summary: "Edit the business reply" })
  @ApiResponse({ status: 200, description: "Reply updated." })
  editReply(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReviewReplyDto) {
    return this.reviews.reply(user, id, dto.body, true);
  }

  @Post(":id/helpful")
  @Audience("USER")
  @ApiOperation({ summary: "Toggle Helpful on a review" })
  @ApiResponse({ status: 201, description: "New helpful state and count." })
  helpful(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.reviews.toggleHelpful(user, id);
  }

  @Post(":id/report")
  @Audience("USER")
  @ApiOperation({ summary: "Report a review" })
  @ApiResponse({ status: 201, description: "Report created." })
  @ApiResponse({ status: 409, description: "You already have an open report on this review." })
  report(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReportReviewDto) {
    return this.reviews.report(user, id, dto);
  }

  @Post(":id/moderate")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.REVIEW_MODERATE)
  @ApiOperation({ summary: "Admin: remove or restore one review" })
  @ApiResponse({ status: 201, description: "New review status." })
  @ApiResponse({ status: 409, description: "Status change not allowed." })
  moderate(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ModerateReviewDto, @ClientInfo() client: ClientInfoValue) {
    return this.reviews.moderate(admin, id, dto, client);
  }
}
