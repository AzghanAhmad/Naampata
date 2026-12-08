import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { AdminPeopleService } from "./admin-people.service";
import { AdminActionReasonDto, ChangeAdminRolesDto, CreateAdminPersonDto, ListAdminPeopleQueryDto } from "./dto/admin-people.dto";

@ApiTags("Admin people")
@ApiBearerAuth()
@Audience("ADMIN")
@Permissions(PERMISSIONS.ADMIN_MANAGE)
@Controller("admin/people")
export class AdminPeopleController {
  constructor(private readonly people: AdminPeopleService) {}

  @Get()
  @ApiOperation({ summary: "List admin people; filter by state, role, search name or email" })
  @ApiOkResponse({ description: "Paginated admin accounts" })
  list(@Query() query: ListAdminPeopleQueryDto) {
    return this.people.list(query);
  }

  @Post()
  @ApiOperation({ summary: "Add an admin: creates an INVITED account and emails a 24-hour invite link" })
  @ApiResponse({ status: 201, description: "Admin invited" })
  @ApiResponse({ status: 400, description: "Unknown role or the Super Admin limit is reached" })
  @ApiResponse({ status: 409, description: "Email already used" })
  create(@CurrentUser() me: Principal, @Body() dto: CreateAdminPersonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.create(me, dto, client);
  }

  @Post(":id/reinvite")
  @HttpCode(200)
  @ApiOperation({ summary: "Send a fresh invite link to a person who has not accepted yet" })
  @ApiResponse({ status: 200, description: "Invite sent" })
  reinvite(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AdminActionReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.reinvite(me, id, dto.reason, client);
  }

  @Put(":id/roles")
  @ApiOperation({ summary: "Replace an admin's roles; ends their sessions" })
  @ApiResponse({ status: 200, description: "Roles changed" })
  @ApiResponse({ status: 400, description: "Would leave no active Super Admin, or exceeds the Super Admin limit" })
  changeRoles(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ChangeAdminRolesDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.changeRoles(me, id, dto.roleIds, dto.reason, client);
  }

  @Post(":id/suspend")
  @HttpCode(200)
  @ApiOperation({ summary: "Suspend an admin account; ends their sessions" })
  @ApiResponse({ status: 403, description: "You cannot suspend your own admin account" })
  suspend(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AdminActionReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.suspend(me, id, dto.reason, client);
  }

  @Post(":id/activate")
  @HttpCode(200)
  @ApiOperation({ summary: "Activate a suspended or locked admin account" })
  @ApiResponse({ status: 200, description: "Account active again" })
  activate(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AdminActionReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.activate(me, id, dto.reason, client);
  }

  @Post(":id/remove")
  @HttpCode(200)
  @ApiOperation({ summary: "Remove an admin account (state REMOVED)" })
  @ApiResponse({ status: 403, description: "You cannot remove your own admin account" })
  @ApiResponse({ status: 400, description: "At least one active Super Admin is required" })
  remove(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AdminActionReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.remove(me, id, dto.reason, client);
  }

  @Post(":id/force-password-reset")
  @HttpCode(200)
  @ApiOperation({ summary: "Force a password reset at next login; ends sessions" })
  @ApiResponse({ status: 200, description: "Reset required" })
  forcePasswordReset(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AdminActionReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.forcePasswordReset(me, id, dto.reason, client);
  }

  @Post(":id/reset-2fa")
  @HttpCode(200)
  @ApiOperation({ summary: "Clear the two-step secret; setup is forced at next login" })
  @ApiResponse({ status: 200, description: "2FA reset" })
  reset2fa(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AdminActionReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.people.reset2fa(me, id, dto.reason, client);
  }
}
