import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, CurrentUser } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { CreateRequestDto, FeedQueryDto } from "./dto/requests.dto";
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
  @ApiOperation({ summary: "Open requests that match my business category and place (owners, managers and staff)" })
  feed(@CurrentUser() user: Principal, @Query() query: FeedQueryDto) {
    return this.requests.feed(user, query);
  }

  @Patch(":id/close")
  @ApiOperation({ summary: "Close one of my requests" })
  close(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.requests.close(user, id);
  }
}
