import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CreateRateOverrideDto, EndRateOverrideDto, MapKeyRestrictionsDto } from "./dto/system.dto";
import { SystemService } from "./system.service";

@ApiTags("Admin system")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/system")
export class SystemController {
  constructor(private readonly system: SystemService) {}

  @Get("index-status")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Search index status. The database provider has no separate index, so rebuildAvailable is false" })
  indexStatus() {
    return this.system.indexStatus();
  }

  @Get("search-health")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Search health from the search log; measures the API does not record are null" })
  searchHealth() {
    return this.system.searchHealth();
  }

  @Get("rate-overrides")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Rate-limit overrides in force" })
  overrides() {
    return this.system.overrides();
  }

  @Post("rate-overrides")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Override one rate limit for one account (with a reason, logged)" })
  @ApiResponse({ status: 404, description: "No such account" })
  addOverride(@CurrentUser() me: Principal, @Body() dto: CreateRateOverrideDto, @ClientInfo() client: ClientInfoValue) {
    return this.system.addOverride(me, dto, client);
  }

  @Delete("rate-overrides/:id")
  @HttpCode(200)
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "End an override (logged)" })
  endOverride(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: EndRateOverrideDto, @ClientInfo() client: ClientInfoValue) {
    return this.system.endOverride(me, id, dto.reason, client);
  }

  @Get("map-keys")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Map and search keys, masked, with their recorded restrictions" })
  mapKeys() {
    return this.system.mapKeys();
  }

  @Put("map-keys/:id/restrictions")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Record the restrictions set for a key (logged)" })
  setRestrictions(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: MapKeyRestrictionsDto, @ClientInfo() client: ClientInfoValue) {
    return this.system.setMapKeyRestrictions(me, id, dto.restrictions, dto.reason, client);
  }
}
