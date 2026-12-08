import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CreateRoleDto, RetireRoleDto, SetRolePermissionsDto, UpdateRoleDto } from "./dto/role.dto";
import { RolesService } from "./roles.service";

@ApiTags("Roles")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("roles")
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @Permissions(PERMISSIONS.ROLES_READ)
  @ApiOperation({ summary: "List admin roles (built-in ones are marked not editable)" })
  @ApiOkResponse({ description: "Roles with permission and holder counts" })
  list() {
    return this.roles.list();
  }

  @Post()
  @Permissions(PERMISSIONS.ROLES_MANAGE)
  @ApiOperation({ summary: "Create a custom role" })
  @ApiResponse({ status: 201, description: "Role created" })
  @ApiResponse({ status: 400, description: "Unknown or forbidden permission, or the custom-role limit is reached" })
  @ApiResponse({ status: 409, description: "Name already used" })
  create(@CurrentUser() me: Principal, @Body() dto: CreateRoleDto, @ClientInfo() client: ClientInfoValue) {
    return this.roles.create(me, dto, client);
  }

  @Patch(":id")
  @Permissions(PERMISSIONS.ROLES_MANAGE)
  @ApiOperation({ summary: "Rename a custom role or change its description" })
  @ApiResponse({ status: 200, description: "Role updated" })
  @ApiResponse({ status: 403, description: "Built-in roles cannot be edited" })
  update(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto, @ClientInfo() client: ClientInfoValue) {
    return this.roles.update(me, id, dto, client);
  }

  @Delete(":id")
  @HttpCode(200)
  @Permissions(PERMISSIONS.ROLES_MANAGE)
  @ApiOperation({ summary: "Retire a custom role (refused while an admin holds it)" })
  @ApiResponse({ status: 200, description: "Role retired" })
  @ApiResponse({ status: 403, description: "Built-in roles cannot be deleted" })
  @ApiResponse({ status: 409, description: "Still held by admins; the holders are listed" })
  remove(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: RetireRoleDto, @ClientInfo() client: ClientInfoValue) {
    return this.roles.remove(me, id, dto.reason, client);
  }

  @Get(":id/permissions")
  @Permissions(PERMISSIONS.ROLES_READ)
  @ApiOperation({ summary: "The permissions a role holds" })
  @ApiOkResponse({ description: "Permission keys of the role" })
  getPermissions(@Param("id", ParseUUIDPipe) id: string) {
    return this.roles.getPermissions(id);
  }

  @Put(":id/permissions")
  @Permissions(PERMISSIONS.PERMISSIONS_MANAGE)
  @ApiOperation({ summary: "Replace a custom role's permission set; ends every holder's sessions" })
  @ApiResponse({ status: 200, description: "Permissions replaced" })
  @ApiResponse({ status: 403, description: "Built-in roles cannot be edited" })
  setPermissions(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: SetRolePermissionsDto, @ClientInfo() client: ClientInfoValue) {
    return this.roles.setPermissions(me, id, dto.permissions, dto.reason, client);
  }
}
