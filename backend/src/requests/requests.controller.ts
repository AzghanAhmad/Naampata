import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, CurrentUser } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { CreateRequestDto, FeedQueryDto, LeadActionDto, RespondRequestDto } from "./dto/requests.dto";
import { RequestsService } from "./requests.service";

@ApiTags("Requests")
@ApiBearerAuth()
@Audience("USER")
@Controller("requests")
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Post a request (visible to matching businesses straight away)" })
  @ApiResponse({ status: 201, description: "The open request" })
  create(@CurrentUser() user: Principal, @Body() dto: CreateRequestDto) {
    return this.requests.create(user, dto);
  }

  @Get("mine")
  @ApiOperation({ summary: "The requests I posted" })
  mine(@CurrentUser() user: Principal, @Query() query: PaginationQueryDto) {
    return this.requests.mine(user, query);
  }

  @Get("feed")
  @ApiOperation({ summary: "Requests matched to my business, by tab (owners, managers and staff)" })
  feed(@CurrentUser() user: Principal, @Query() query: FeedQueryDto) {
    return this.requests.feed(user, query);
  }

  @Get("feed/unread")
  @ApiOperation({ summary: "How many matched requests my business has not looked at yet" })
  unread(@CurrentUser() user: Principal, @Query() query: LeadActionDto) {
    return this.requests.unread(user, query.businessId);
  }

  @Post("feed/seen")
  @ApiOperation({ summary: "Mark every delivered request as seen" })
  seen(@CurrentUser() user: Principal, @Body() dto: LeadActionDto) {
    return this.requests.markSeen(user, dto.businessId);
  }

  @Post(":id/respond")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Respond to a matched request: opens a chat with the poster" })
  respond(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RespondRequestDto) {
    return this.requests.respond(user, id, dto);
  }

  @Post(":id/dismiss")
  @ApiOperation({ summary: "Dismiss a matched request" })
  dismiss(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: LeadActionDto) {
    return this.requests.setLeadState(user, id, dto.businessId, "DISMISSED");
  }

  @Post(":id/restore")
  @ApiOperation({ summary: "Restore a dismissed request" })
  restore(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: LeadActionDto) {
    return this.requests.setLeadState(user, id, dto.businessId, "NEW");
  }

  @Patch(":id")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Edit my open request (re-runs matching; not a new daily post)" })
  update(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: CreateRequestDto) {
    return this.requests.update(user, id, dto);
  }

  @Patch(":id/close")
  @ApiOperation({ summary: "Close one of my requests" })
  close(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.requests.close(user, id);
  }
}
