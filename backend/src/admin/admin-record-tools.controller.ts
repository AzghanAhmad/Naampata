import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsIn, IsUUID } from "class-validator";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions, Roles } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { AdminRecordToolsService } from "./admin-record-tools.service";
import { AdjustDaysDto, ChangeCategoryDto, MovePinDto } from "./dto/admin-record-tools.dto";

class HistoryQueryDto {
  @IsIn(["Business", "Listing"])
  resourceType: "Business" | "Listing";

  @IsUUID()
  resourceId: string;
}

/**
 * In the panel a "listing" is a business. The API's /admin/listings are the posts (offers, events ...). The pin and category
 * routes therefore live under /admin/businesses, with /admin/listings/:id/pin|category kept as aliases that take the business id.
 */
@ApiTags("Admin record tools")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin")
export class AdminRecordToolsController {
  constructor(private readonly tools: AdminRecordToolsService) {}

  @Patch(["businesses/:id/pin", "listings/:id/pin"])
  @Roles("SUPER_ADMIN")
  @ApiOperation({ summary: "Super Admin: move a listing's map pin (reason required; the owner is told old and new)" })
  pin(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: MovePinDto, @ClientInfo() c: ClientInfoValue) {
    return this.tools.movePin(id, admin, dto, c);
  }

  @Patch(["businesses/:id/category", "listings/:id/category"])
  @Roles("SUPER_ADMIN")
  @ApiOperation({ summary: "Super Admin: correct a wrongly set category (reason required; the owner is told old and new)" })
  category(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ChangeCategoryDto, @ClientInfo() c: ClientInfoValue) {
    return this.tools.changeCategory(id, admin, dto, c);
  }

  @Post("listings/:id/days")
  @Roles("SUPER_ADMIN")
  @ApiOperation({ summary: "Super Admin: add or remove paid days on an item (reason required; never below the days used)" })
  days(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: AdjustDaysDto, @ClientInfo() c: ClientInfoValue) {
    return this.tools.adjustDays(id, admin, dto, c);
  }

  @Get("listings/:id/insights")
  @Permissions(PERMISSIONS.LISTING_READ)
  @ApiOperation({ summary: "Item detail extras: versions, days ledger, own numbers, saved by" })
  insights(@Param("id", ParseUUIDPipe) id: string) {
    return this.tools.itemInsights(id);
  }

  @Get("history")
  @ApiOperation({ summary: "A business's or item's history with admin names and old/new values" })
  history(@CurrentUser() admin: Principal, @Query() q: HistoryQueryDto) {
    return this.tools.history(admin, q.resourceType, q.resourceId);
  }
}
