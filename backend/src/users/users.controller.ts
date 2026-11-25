import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser } from "../common/decorators";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import type { Principal } from "../common/interfaces/principal";
import { NotificationQueryDto } from "../notifications/dto/notification-query.dto";
import { NotificationsService } from "../notifications/notifications.service";
import { DeleteAccountDto, MarketingConsentDto, UpdateNotificationPreferencesDto, UpdateProfileDto } from "./dto/users.dto";
import { UsersService } from "./users.service";

@ApiTags("Users")
@ApiBearerAuth()
@Audience("USER")
@Controller("users/me")
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  @ApiOperation({ summary: "My account: profile, roles, status and business summary." })
  @ApiResponse({ status: 200, description: "The account." })
  me(@CurrentUser() principal: Principal) {
    return this.users.getMe(principal);
  }

  @Patch()
  @ApiOperation({ summary: "Update name, country, phone and profile fields. Name: 5 changes per 30 days; country: once per 24 hours." })
  @ApiResponse({ status: 200, description: "The updated account." })
  @ApiResponse({ status: 429, description: "Change limit reached." })
  update(@CurrentUser() principal: Principal, @Body() dto: UpdateProfileDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.updateMe(principal, dto, client);
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Request account deletion (password required). Signing in within 30 days restores the account." })
  @ApiResponse({ status: 200, description: "Deletion scheduled; sessions ended." })
  @ApiResponse({ status: 401, description: "Wrong password." })
  remove(@CurrentUser() principal: Principal, @Body() dto: DeleteAccountDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.deleteMe(principal, dto.password, client);
  }

  @Get("activity")
  @ApiOperation({ summary: "My account history (newest first) and signed-in sessions." })
  @ApiResponse({ status: 200, description: "{ history, sessions }" })
  activity(@CurrentUser() principal: Principal, @Query() query: PaginationQueryDto) {
    return this.users.activity(principal, query);
  }

  @Get("sessions")
  @ApiOperation({ summary: "Where I am signed in." })
  @ApiResponse({ status: 200, description: "Active sessions; the current one is flagged." })
  sessions(@CurrentUser() principal: Principal) {
    return this.users.listSessions(principal);
  }

  @Delete("sessions/:id")
  @ApiOperation({ summary: "Sign out one of my sessions." })
  @ApiResponse({ status: 200, description: "Session ended." })
  @ApiResponse({ status: 404, description: "Not one of my active sessions." })
  endSession(@CurrentUser() principal: Principal, @Param("id", ParseUUIDPipe) id: string, @ClientInfo() client: ClientInfoValue) {
    return this.users.endSession(principal, id, client);
  }

  @Put("marketing")
  @ApiOperation({ summary: "Set the marketing-email choice." })
  @ApiResponse({ status: 200, description: "{ marketingOptIn }" })
  marketing(@CurrentUser() principal: Principal, @Body() dto: MarketingConsentDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.setMarketing(principal, dto.optIn, client);
  }

  @Get("notifications/preferences")
  @ApiOperation({ summary: "Notification switches per category (account and security are always on)." })
  @ApiResponse({ status: 200, description: "One row per category." })
  preferences(@CurrentUser("id") userId: string) {
    return this.users.getNotificationPreferences(userId);
  }

  @Patch("notifications/preferences")
  @ApiOperation({ summary: "Change in-app and email switches per category." })
  @ApiResponse({ status: 200, description: "The updated preferences." })
  @ApiResponse({ status: 400, description: "Tried to switch off a security or account category." })
  updatePreferences(@CurrentUser() principal: Principal, @Body() dto: UpdateNotificationPreferencesDto) {
    return this.users.updateNotificationPreferences(principal, dto);
  }

  @Get("notifications")
  @ApiOperation({ summary: "Alias of GET /notifications." })
  @ApiResponse({ status: 200, description: "Paginated notifications." })
  notificationsList(@CurrentUser("id") userId: string, @Query() query: NotificationQueryDto) {
    return this.notifications.list(userId, query);
  }
}
