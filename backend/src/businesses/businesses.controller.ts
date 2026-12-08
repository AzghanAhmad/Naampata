import { Throttle } from "@nestjs/throttler";
import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, OptionalAuth, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { PlanTier } from "@prisma/client";
import { OpenLogService } from "../audit/open-log.service";
import { BusinessesService } from "./businesses.service";
import { PhoneReportsService } from "./phone-reports.service";
import { BusinessModerationService } from "./business-moderation.service";
import { BusinessMembersService } from "./business-members.service";
import { BusinessMediaService } from "./business-media.service";
import { CreateBusinessDto } from "./dto/create-business.dto";
import { UpdateBusinessDto } from "./dto/update-business.dto";
import { AddMemberDto, ApproveDto, ChangePlanDto, DeleteBusinessDto, PhoneReportDto, ReasonDto, UpdateMemberDto } from "./dto/misc.dto";
import { AddMediaDto } from "./dto/media.dto";
import { ReplaceHoursDto } from "./dto/hours.dto";

@ApiTags("Businesses")
@ApiBearerAuth()
@Controller("businesses")
export class BusinessesController {
  constructor(
    private readonly businesses: BusinessesService,
    private readonly moderation: BusinessModerationService,
    private readonly members: BusinessMembersService,
    private readonly media: BusinessMediaService,
    private readonly phoneReports: PhoneReportsService,
    private readonly opens: OpenLogService,
  ) {}

  @Post()
  @Audience("USER")
  @ApiOperation({ summary: "Create the account's business (one per account)" })
  @ApiResponse({ status: 201, description: "Business created as PENDING, or DRAFT when draft is true" })
  @ApiResponse({ status: 409, description: "The account already has a business" })
  create(@CurrentUser() user: Principal, @Body() dto: CreateBusinessDto) {
    return this.businesses.create(user, dto);
  }

  @Get("mine")
  @Audience("USER")
  @ApiOperation({ summary: "The business the caller owns or helps run (null when none)" })
  @ApiResponse({ status: 200, description: "Full owner view" })
  mine(@CurrentUser("id") userId: string) {
    return this.businesses.mine(userId);
  }

  @Get("by-slug/:slug")
  @OptionalAuth() // an optional token lets the view be attributed to the signed-in account
  @ApiOperation({ summary: "Public business page by slug; records a view" })
  @ApiResponse({ status: 200, description: "Public view of a LIVE business" })
  @ApiResponse({ status: 404, description: "Not found or not live" })
  bySlug(@Param("slug") slug: string, @CurrentUser() user: Principal | undefined, @Headers("x-viewer-key") viewerKey?: string) {
    return this.businesses.findBySlug(slug, user, viewerKey);
  }

  @Post(":id/phone-reports")
  @OptionalAuth() // listing pages need no sign-in; a guest is counted by a hash of IP and user agent
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @ApiOperation({ summary: "Report a number shown on a listing. Enough distinct reporters hide it automatically" })
  @ApiResponse({ status: 201, description: "{ ok, hidden }" })
  reportNumber(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal | undefined, @ClientInfo() client: ClientInfoValue, @Body() dto: PhoneReportDto) {
    return this.phoneReports.report(id, user, client, dto);
  }

  @Get(":id/hidden-numbers")
  @Audience("USER")
  @ApiOperation({ summary: "Numbers of the business hidden after reports (members only; no reporter detail)" })
  @ApiResponse({ status: 200, description: "[{ numberKey, number, label }]" })
  hiddenNumbers(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.phoneReports.hiddenForOwner(id, user);
  }

  @Get(":id")
  @OptionalAuth()
  @ApiOperation({ summary: "A business: full view for members and admins, public view for others (LIVE only)" })
  @ApiResponse({ status: 200, description: "Business" })
  @ApiResponse({ status: 404, description: "Not found, or not live for an outsider" })
  async findOne(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user?: Principal, @ClientInfo() client?: ClientInfoValue) {
    const business = await this.businesses.findOne(id, user);
    // An admin looking at a business listing is investigation access: one LISTING_OPENED row (repeats within 60 s collapse).
    if (user?.type === "ADMIN") await this.opens.logOpen(user, "LISTING_OPENED", "Business", id, client);
    return business;
  }

  @Patch(":id")
  @Audience("USER")
  @ApiOperation({ summary: "Edit the business profile (a LIVE business stays LIVE)" })
  @ApiResponse({ status: 200, description: "Updated business" })
  update(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: UpdateBusinessDto) {
    return this.businesses.update(id, user, dto);
  }

  @Delete(":id")
  @Audience("USER")
  @ApiOperation({ summary: "Delete the business (owner only; type the exact name)" })
  @ApiResponse({ status: 200, description: "Business soft-deleted" })
  remove(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: DeleteBusinessDto, @ClientInfo() client: ClientInfoValue) {
    return this.businesses.remove(id, user, dto.confirmName, client.ipAddress);
  }

  @Post(":id/plan")
  @HttpCode(200)
  @Audience("USER")
  @ApiOperation({ summary: "Switch the business between the Free and Paid plan (no payment yet; owner only)" })
  @ApiResponse({ status: 200, description: "{ id, plan, changed }" })
  changePlan(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: ChangePlanDto, @ClientInfo() client: ClientInfoValue) {
    return this.businesses.changePlan(id, user, dto.plan as PlanTier, client.ipAddress);
  }

  @Post(":id/deactivate")
  @HttpCode(200)
  @Audience("USER")
  @ApiOperation({ summary: "Hide a live business until reactivated" })
  @ApiResponse({ status: 200, description: "Business DEACTIVATED" })
  deactivate(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.businesses.deactivate(id, user);
  }

  @Post(":id/reactivate")
  @HttpCode(200)
  @Audience("USER")
  @ApiOperation({ summary: "Show a deactivated business again" })
  @ApiResponse({ status: 200, description: "Business LIVE" })
  reactivate(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.businesses.reactivate(id, user);
  }

  // ---- members -------------------------------------------------------------------------------------------------

  @Get(":id/members")
  @Audience("USER")
  @ApiOperation({ summary: "People who help run the business" })
  @ApiResponse({ status: 200, description: "Members" })
  listMembers(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal) {
    return this.members.list(id, user);
  }

  @Post(":id/members")
  @Audience("USER")
  @ApiOperation({ summary: "Add a member by email (owner only)" })
  @ApiResponse({ status: 201, description: "Member added" })
  addMember(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: AddMemberDto) {
    return this.members.add(id, user, dto);
  }

  @Patch(":id/members/:memberId")
  @Audience("USER")
  @ApiOperation({ summary: "Change a member's role (owner only)" })
  @ApiResponse({ status: 200, description: "Member updated" })
  updateMember(@Param("id", ParseUUIDPipe) id: string, @Param("memberId", ParseUUIDPipe) memberId: string, @CurrentUser() user: Principal, @Body() dto: UpdateMemberDto) {
    return this.members.update(id, memberId, user, dto);
  }

  @Delete(":id/members/:memberId")
  @Audience("USER")
  @ApiOperation({ summary: "Remove a member (owner only; the owner cannot be removed)" })
  @ApiResponse({ status: 200, description: "Member removed" })
  removeMember(@Param("id", ParseUUIDPipe) id: string, @Param("memberId", ParseUUIDPipe) memberId: string, @CurrentUser() user: Principal) {
    return this.members.remove(id, memberId, user);
  }

  // ---- media and hours -----------------------------------------------------------------------------------------

  @Post(":id/media")
  @Audience("USER")
  @ApiOperation({ summary: "Add a logo, cover or gallery photo by URL (Free 3 / Paid 200 gallery photos)" })
  @ApiResponse({ status: 201, description: "Media stored" })
  addMedia(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: AddMediaDto) {
    return this.media.add(id, user, dto);
  }

  @Delete(":id/media/:mediaId")
  @Audience("USER")
  @ApiOperation({ summary: "Remove a photo" })
  @ApiResponse({ status: 200, description: "Photo removed" })
  removeMedia(@Param("id", ParseUUIDPipe) id: string, @Param("mediaId", ParseUUIDPipe) mediaId: string, @CurrentUser() user: Principal) {
    return this.media.remove(id, mediaId, user);
  }

  @Put(":id/hours")
  @Audience("USER")
  @ApiOperation({ summary: "Replace the weekly opening hours" })
  @ApiResponse({ status: 200, description: "New hours" })
  replaceHours(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: Principal, @Body() dto: ReplaceHoursDto) {
    return this.media.replaceHours(id, user, dto);
  }

  // ---- admin workflow ------------------------------------------------------------------------------------------

  @Post(":id/approve")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.BUSINESS_APPROVE)
  @ApiOperation({ summary: "Admin: approve a PENDING business (reason required)" })
  @ApiResponse({ status: 200, description: "Business LIVE" })
  @ApiResponse({ status: 409, description: "Business is not pending" })
  approve(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ApproveDto, @ClientInfo() c: ClientInfoValue) {
    return this.moderation.approve(id, admin, dto.reason, c.ipAddress, c.userAgent);
  }

  @Post(":id/reject")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.BUSINESS_REJECT)
  @ApiOperation({ summary: "Admin: reject a PENDING business (reason required)" })
  @ApiResponse({ status: 200, description: "Business REJECTED" })
  reject(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ReasonDto, @ClientInfo() c: ClientInfoValue) {
    return this.moderation.reject(id, admin, dto.reason, c.ipAddress, c.userAgent);
  }

  @Post(":id/suspend")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.BUSINESS_SUSPEND)
  @ApiOperation({ summary: "Admin: suspend a LIVE business (reason required)" })
  @ApiResponse({ status: 200, description: "Business SUSPENDED" })
  suspend(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ReasonDto, @ClientInfo() c: ClientInfoValue) {
    return this.moderation.suspend(id, admin, dto.reason, c.ipAddress, c.userAgent);
  }

  @Post(":id/restore")
  @HttpCode(200)
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.BUSINESS_RESTORE)
  @ApiOperation({ summary: "Admin: restore a SUSPENDED business (reason required)" })
  @ApiResponse({ status: 200, description: "Business LIVE" })
  restore(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() admin: Principal, @Body() dto: ApproveDto, @ClientInfo() c: ClientInfoValue) {
    return this.moderation.restore(id, admin, dto.reason, c.ipAddress, c.userAgent);
  }
}
