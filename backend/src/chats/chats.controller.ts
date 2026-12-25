import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, CurrentUser } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import { FeedQueryDto } from "../requests/dto/requests.dto";
import { SendMessageDto, StartChatDto } from "./dto/chats.dto";
import { ChatsService } from "./chats.service";

@ApiTags("Chats")
@ApiBearerAuth()
@Audience("USER")
@Controller("chats")
export class ChatsController {
  constructor(private readonly chats: ChatsService) {}

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Start (or reuse) a chat with a business and send the first message (text, one photo, or both)" })
  start(@CurrentUser() user: Principal, @Body() dto: StartChatDto) {
    return this.chats.start(user, dto.businessId, dto.text, dto.imageUrl);
  }

  @Get()
  @ApiOperation({ summary: "My chats as a customer" })
  mine(@CurrentUser() user: Principal, @Query() query: PaginationQueryDto) {
    return this.chats.mine(user, query);
  }

  @Get("business")
  @ApiOperation({ summary: "Chats customers started with my business (owner, manager or staff)" })
  forBusiness(@CurrentUser() user: Principal, @Query() query: FeedQueryDto) {
    return this.chats.forBusiness(user, query.businessId, query);
  }

  @Get(":id/messages")
  @ApiOperation({ summary: "Messages of a chat (either side); marks it read for the caller" })
  messages(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Query() query: PaginationQueryDto) {
    return this.chats.messages(user, id, query);
  }

  @Post(":id/messages")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: "Send a message in a chat (text, one photo, or both)" })
  send(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return this.chats.send(user, id, dto.text, dto.imageUrl);
  }
}
