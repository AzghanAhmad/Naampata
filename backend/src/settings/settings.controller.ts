import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { ListSettingsQueryDto, PreviewQueryDto, RestoreSettingDto, UpdateSettingDto } from "./dto/settings.dto";
import { SettingsService } from "./settings.service";

@ApiTags("Settings")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "List platform settings (name, value, unit, version, updatedAt); search by name, filter by group" })
  @ApiOkResponse({ description: "Paginated settings" })
  list(@Query() query: ListSettingsQueryDto) {
    return this.settings.list(query);
  }

  @Get(":key")
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "One setting with its version history" })
  @ApiResponse({ status: 404, description: "No setting with that name" })
  getOne(@Param("key") key: string) {
    return this.settings.getOne(key);
  }

  @Patch(":key")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Change a setting (creates the next version). Use ?preview=true to see old and new value without saving" })
  @ApiResponse({ status: 200, description: "Saved version, or the preview" })
  @ApiResponse({ status: 400, description: "Value has the wrong type or is out of range" })
  update(
    @CurrentUser() me: Principal,
    @Param("key") key: string,
    @Query() q: PreviewQueryDto,
    @Body() dto: UpdateSettingDto,
    @ClientInfo() client: ClientInfoValue,
  ) {
    return this.settings.update(me, key, dto.value, { preview: q.preview, reason: dto.reason }, client);
  }

  @Post(":key/restore/:version")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Restore an old version: saves its value as the next version, history is never rewound" })
  @ApiResponse({ status: 201, description: "New version created" })
  @ApiResponse({ status: 404, description: "Version not found" })
  restore(
    @CurrentUser() me: Principal,
    @Param("key") key: string,
    @Param("version", ParseIntPipe) version: number,
    @Body() dto: RestoreSettingDto,
    @ClientInfo() client: ClientInfoValue,
  ) {
    return this.settings.restore(me, key, version, dto.reason, client);
  }
}
