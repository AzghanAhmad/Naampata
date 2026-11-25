import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { AppealsService } from "./appeals.service";
import { AppealDecisionDto, CreateAppealDto, ListAppealsQueryDto, UpdateAppealDto } from "./dto/appeals.dto";

@ApiTags("Appeals")
@ApiBearerAuth()
@Controller("appeals")
export class AppealsController {
  constructor(private readonly appeals: AppealsService) {}

  @Post()
  @Audience("USER")
  @ApiOperation({ summary: "Appeal a removed or suspended item of my own" })
  @ApiResponse({ status: 201, description: "Appeal sent." })
  @ApiResponse({ status: 409, description: "Nothing removed, or already appealed." })
  create(@CurrentUser() user: Principal, @Body() dto: CreateAppealDto) {
    return this.appeals.create(user, dto);
  }

  @Get("mine")
  @Audience("USER")
  @ApiOperation({ summary: "My appeals" })
  @ApiResponse({ status: 200, description: "Paginated appeals." })
  mine(@CurrentUser() user: Principal, @Query() query: ListAppealsQueryDto) {
    return this.appeals.mine(user, query);
  }

  @Get()
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.APPEAL_READ)
  @ApiOperation({ summary: "Appeals queue, oldest first, with days waiting" })
  @ApiResponse({ status: 200, description: "Paginated appeals with originalReasonVisible." })
  list(@CurrentUser() admin: Principal, @Query() query: ListAppealsQueryDto) {
    return this.appeals.list(admin, query);
  }

  @Get(":id")
  @ApiOperation({ summary: "One appeal (the appellant, or an admin with appeal.read)" })
  @ApiResponse({ status: 200, description: "The appeal." })
  get(@CurrentUser() principal: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.appeals.get(id, principal);
  }

  @Patch(":id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.APPEAL_REVIEW)
  @ApiOperation({ summary: "Assign an appeal to me or start its review" })
  @ApiResponse({ status: 200, description: "Updated appeal." })
  update(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateAppealDto, @ClientInfo() client: ClientInfoValue) {
    return this.appeals.update(admin, id, dto, client);
  }

  @Post(":id/decision")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.APPEAL_REVIEW)
  @ApiOperation({ summary: "Uphold or overturn an appeal (final)" })
  @ApiResponse({ status: 201, description: "Appeal decided." })
  @ApiResponse({ status: 403, description: "You made the original decision." })
  @ApiResponse({ status: 409, description: "Already decided." })
  decide(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AppealDecisionDto, @ClientInfo() client: ClientInfoValue) {
    return this.appeals.decide(admin, id, dto, client);
  }
}
