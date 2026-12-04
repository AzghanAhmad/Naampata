import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, OptionalAuth, Permissions, Public } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { ReasonDto, OptionalNoteDto } from "../businesses/dto/misc.dto";
import { ListingsService } from "./listings.service";
import { CreateListingDto, UpdateListingDto } from "./dto/listing-fields.dto";
import { ListingQueryDto, MyListingsQueryDto } from "./dto/listing-query.dto";

@ApiTags("Listings")
@ApiBearerAuth()
@Controller("listings")
export class ListingsController {
  constructor(private readonly listings: ListingsService) {}

  @Post()
  @Audience("USER")
  @ApiOperation({ summary: "Create an offer, event, auction or opportunity for the caller's business" })
  @ApiResponse({ status: 201, description: "Listing created as DRAFT or PENDING" })
  create(@CurrentUser() user: Principal, @Body() dto: CreateListingDto) {
    return this.listings.create(user, dto);
  }

  @Get()
  @Public()
  @ApiOperation({ summary: "Public list of live listings (filters, sorts, pages)" })
  @ApiResponse({ status: 200, description: "Paginated live listings" })
  list(@Query() query: ListingQueryDto) {
    return this.listings.list(query);
  }

  @Get("mine")
  @Audience("USER")
  @ApiOperation({ summary: "Listings of the caller's business, any status except deleted" })
  @ApiResponse({ status: 200, description: "Paginated listings" })
  mine(@CurrentUser("id") userId: string, @Query() query: MyListingsQueryDto) {
    return this.listings.mine(userId, query);
  }

  @Get(":id")
  @OptionalAuth()
  @ApiOperation({ summary: "One listing: public when live, full for the business team and admins" })
  @ApiResponse({ status: 200, description: "Listing" })
  @ApiResponse({ status: 404, description: "Not found or not public" })
  findOne(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user?: Principal) {
    return this.listings.findOne(id, user);
  }

  @Patch(":id")
  @Audience("USER")
  @ApiOperation({ summary: "Edit a listing that is not ended or removed (material changes to a live one send it back for review; paid days are kept)" })
  @ApiResponse({ status: 200, description: "Updated listing" })
  @ApiResponse({ status: 409, description: "Ended, cancelled or removed listings cannot be edited; duplicate instead" })
  update(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: UpdateListingDto) {
    return this.listings.update(id, user, dto);
  }

  @Delete(":id")
  @Audience("USER")
  @ApiOperation({ summary: "Delete a listing (soft delete; bought days are not returned)" })
  @ApiResponse({ status: 200, description: "Listing deleted" })
  remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.listings.remove(id, user);
  }

  @Post(":id/duplicate")
  @Audience("USER")
  @ApiOperation({ summary: "Copy a listing into a new draft" })
  @ApiResponse({ status: 201, description: "New draft" })
  duplicate(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.listings.duplicate(id, user);
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @Audience("USER")
  @ApiOperation({ summary: "Cancel a scheduled or live listing (not for opportunities)" })
  @ApiResponse({ status: 200, description: "Listing cancelled" })
  cancel(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.listings.cancel(id, user);
  }

  @Post(":id/remove")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.LISTING_MODERATE)
  @ApiOperation({ summary: "Admin: remove a listing (reason required)" })
  @ApiResponse({ status: 200, description: "Listing REMOVED" })
  adminRemove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ReasonDto, @ClientInfo() c: ClientInfoValue) {
    return this.listings.adminRemove(id, admin, dto.reason, c.ipAddress, c.userAgent);
  }

  @Post(":id/approve")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.LISTING_MODERATE)
  @ApiOperation({ summary: "Admin: approve a pending listing (it becomes LIVE; public once it has paid days)" })
  @ApiResponse({ status: 200, description: "Listing LIVE" })
  adminApprove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: OptionalNoteDto, @ClientInfo() c: ClientInfoValue) {
    return this.listings.adminApprove(id, admin, dto.note, c.ipAddress, c.userAgent);
  }

  @Post(":id/decline")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.LISTING_MODERATE)
  @ApiOperation({ summary: "Admin: decline a pending listing (reason required); it goes back to DRAFT for the owner to fix" })
  @ApiResponse({ status: 200, description: "Listing DRAFT with the reason" })
  adminDecline(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ReasonDto, @ClientInfo() c: ClientInfoValue) {
    return this.listings.adminDecline(id, admin, dto.reason, c.ipAddress, c.userAgent);
  }

  @Post(":id/restore")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.LISTING_MODERATE)
  @ApiOperation({ summary: "Admin: restore a removed listing" })
  @ApiResponse({ status: 200, description: "Listing restored" })
  adminRestore(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: OptionalNoteDto, @ClientInfo() c: ClientInfoValue) {
    return this.listings.adminRestore(id, admin, dto.note, c.ipAddress, c.userAgent);
  }
}
