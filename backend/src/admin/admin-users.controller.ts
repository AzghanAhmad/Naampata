import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import { PaginationQueryDto } from "../common/dto/pagination.dto";
import type { Principal } from "../common/interfaces/principal";
import { OpenLogService } from "../audit/open-log.service";
import { AdminAccountService } from "./admin-account.service";
import { AdminUsersService } from "./admin-users.service";
import { ActivateUserDto, AddNoteDto, ListUsersQueryDto, OpenChatDto, SuspendUserDto } from "./dto/admin-users.dto";

@ApiTags("Admin users")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/users")
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly account: AdminAccountService,
    private readonly opens: OpenLogService,
  ) {}

  @Get()
  @Permissions(PERMISSIONS.USER_READ)
  @ApiOperation({ summary: "List accounts; filter by status, country, date range; search email or name" })
  @ApiOkResponse({ description: "Paginated accounts (sort: createdAt, email, displayName, lastLoginAt, status)" })
  list(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @Get(":id")
  @Permissions(PERMISSIONS.USER_READ)
  @ApiOperation({ summary: "Full account detail with business, review and report counts, session count" })
  @ApiResponse({ status: 404, description: "Account not found" })
  async detail(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @ClientInfo() client: ClientInfoValue) {
    const base = await this.users.detail(id);
    // Opening an account is investigation access (Rulebook 3.2.4, AP 3.6): one ACCOUNT_OPENED row; repeats within 60 s collapse.
    await this.opens.logOpen(me, "ACCOUNT_OPENED", "User", id, client);
    // Trust, violations, appeals and the rest are for moderation roles; a Support Agent keeps the reduced view.
    return me.permissions.includes(PERMISSIONS.REPORT_READ) ? { ...base, ...(await this.account.extras(id)) } : base;
  }

  @Get(":id/name")
  @Permissions(PERMISSIONS.USER_READ)
  @ApiOperation({ summary: "Display name only (for labels on other pages). Not an account open, so it is not logged" })
  name(@Param("id", ParseUUIDPipe) id: string) {
    return this.users.displayName(id);
  }

  @Get(":id/history")
  @Permissions(PERMISSIONS.USER_READ, PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "History tab: audit rows about the account with the admin name, reason and old to new values" })
  history(@Param("id", ParseUUIDPipe) id: string, @Query() query: PaginationQueryDto) {
    return this.account.history(id, query);
  }

  @Get(":id/notes")
  @Permissions(PERMISSIONS.USER_READ, PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "Admin notes about the account, newest first" })
  notes(@Param("id", ParseUUIDPipe) id: string) {
    return this.account.notes(id);
  }

  @Post(":id/notes")
  @Permissions(PERMISSIONS.USER_READ, PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "Add an admin note (author and time are stored; the add is audit logged)" })
  addNote(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AddNoteDto, @ClientInfo() client: ClientInfoValue) {
    return this.account.addNote(me, id, dto.body, client);
  }

  @Get(":id/purchases")
  @Permissions(PERMISSIONS.USER_READ, PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "NAAMPATA's purchase log for the account (verified store purchases). Read-only: no plan can be changed from here" })
  purchases(@Param("id", ParseUUIDPipe) id: string) {
    return this.account.purchases(id);
  }

  @Get(":id/chats")
  @Permissions(PERMISSIONS.USER_READ, PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "The account's chat threads (no message text)" })
  chats(@Param("id", ParseUUIDPipe) id: string) {
    return this.account.chats(id);
  }

  @Post(":id/chats/:threadId/open")
  @HttpCode(200)
  @Permissions(PERMISSIONS.USER_READ, PERMISSIONS.REPORT_READ)
  @ApiOperation({ summary: "Open one conversation (reason required); logged as CHAT_OPENED" })
  openChat(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Param("threadId", ParseUUIDPipe) threadId: string, @Body() dto: OpenChatDto, @ClientInfo() client: ClientInfoValue) {
    return this.account.openChat(me, id, threadId, dto.reason, client);
  }

  @Get(":id/activity")
  @Permissions(PERMISSIONS.USER_READ)
  @ApiOperation({ summary: "Audit rows about or by the account, plus its recent sessions" })
  @ApiOkResponse({ description: "Sessions and a page of audit rows" })
  activity(@Param("id", ParseUUIDPipe) id: string, @Query() query: PaginationQueryDto) {
    return this.users.activity(id, query);
  }

  @Post(":id/suspend")
  @HttpCode(200)
  @Permissions(PERMISSIONS.USER_SUSPEND)
  @ApiOperation({ summary: "Suspend an account (reason required); ends all its sessions and notifies the person" })
  @ApiResponse({ status: 200, description: "Account suspended" })
  @ApiResponse({ status: 409, description: "Already suspended" })
  suspend(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SuspendUserDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.suspend(me, id, dto.reason, client);
  }

  @Post(":id/activate")
  @HttpCode(200)
  @Permissions(PERMISSIONS.USER_ACTIVATE)
  @ApiOperation({ summary: "Lift a suspension" })
  @ApiResponse({ status: 200, description: "Account active again" })
  activate(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ActivateUserDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.activate(me, id, dto.reason, client);
  }

  @Post(":id/end-sessions")
  @HttpCode(200)
  @Permissions(PERMISSIONS.USER_SUSPEND)
  @ApiOperation({ summary: "End every live session of an account (reason required)" })
  @ApiResponse({ status: 200, description: "Sessions ended; the count is returned" })
  endSessions(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SuspendUserDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.endSessions(me, id, dto.reason, client);
  }

  @Post(":id/restrict-requests")
  @HttpCode(200)
  @Permissions(PERMISSIONS.USER_SUSPEND)
  @ApiOperation({ summary: "Stop an account from posting Requests (reason required)" })
  @ApiResponse({ status: 409, description: "Already restricted" })
  restrictRequests(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SuspendUserDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.setRequestsRestricted(me, id, true, dto.reason, client);
  }

  @Post(":id/lift-requests-restriction")
  @HttpCode(200)
  @Permissions(PERMISSIONS.USER_ACTIVATE)
  @ApiOperation({ summary: "Let an account post Requests again" })
  liftRequestsRestriction(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SuspendUserDto, @ClientInfo() client: ClientInfoValue) {
    return this.users.setRequestsRestricted(me, id, false, dto.reason, client);
  }
}
