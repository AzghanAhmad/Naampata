import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, CurrentUser, OptionalAuth, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { AddMessageDto, CreateTicketDto, ListTicketsQueryDto, UpdateTicketDto } from "./dto/support.dto";
import { SupportService } from "./support.service";

@ApiTags("Support")
@ApiBearerAuth()
@Controller("support/tickets")
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post()
  @OptionalAuth()
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @ApiOperation({ summary: "Contact us (guests may write). A second message from the same email joins the open ticket." })
  @ApiResponse({ status: 201, description: "Ticket number and whether the message joined an open ticket." })
  create(@CurrentUser() user: Principal | undefined, @Body() dto: CreateTicketDto) {
    return this.support.createTicket(user, dto);
  }

  @Get()
  @ApiOperation({ summary: "My tickets (user) or the support inbox (admin with support.read), oldest open first" })
  @ApiResponse({ status: 200, description: "Paginated tickets." })
  list(@CurrentUser() user: Principal, @Query() query: ListTicketsQueryDto) {
    return this.support.list(user, query);
  }

  @Get(":id")
  @ApiOperation({ summary: "One ticket with its messages (owner or admin with support.read)" })
  @ApiResponse({ status: 200, description: "The ticket." })
  get(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.support.get(id, user);
  }

  @Post(":id/messages")
  @ApiOperation({ summary: "Reply on a ticket (owner, or admin with support.reply)" })
  @ApiResponse({ status: 201, description: "The new message." })
  @ApiResponse({ status: 409, description: "The ticket is closed." })
  addMessage(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AddMessageDto) {
    return this.support.addMessage(user, id, dto);
  }

  @Patch(":id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.SUPPORT_MANAGE)
  @ApiOperation({ summary: "Close or assign a ticket" })
  @ApiResponse({ status: 200, description: "Updated ticket." })
  update(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateTicketDto) {
    return this.support.update(admin, id, dto);
  }
}
