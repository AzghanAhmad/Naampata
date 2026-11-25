import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import { PermissionsService } from "./permissions.service";

@ApiTags("Permissions")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("permissions")
export class PermissionsController {
  constructor(private readonly permissions: PermissionsService) {}

  @Get()
  @Permissions(PERMISSIONS.ROLES_READ)
  @ApiOperation({ summary: "The master permission catalogue, grouped" })
  @ApiOkResponse({ description: "Groups of permission keys with descriptions" })
  list() {
    return this.permissions.catalogue();
  }
}
