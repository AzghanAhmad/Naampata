import { Controller, Delete, Get, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, CurrentUser, Public } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { EngagementService } from "./engagement.service";

@ApiTags("Engagement")
@ApiBearerAuth()
@Controller("engagement")
export class EngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Get("businesses/:id/counts")
  @Public()
  @ApiOperation({ summary: "Public save and follower counters" })
  counts(@Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.counts(id);
  }

  @Get("businesses/:id")
  @Audience("USER")
  @ApiOperation({ summary: "Whether I saved or follow this business, with the counters" })
  state(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.businessState(user, id);
  }

  @Put("businesses/:id/save")
  @Audience("USER")
  @ApiOperation({ summary: "Save a business" })
  save(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.setSaved(user, "BUSINESS", id, true);
  }

  @Delete("businesses/:id/save")
  @Audience("USER")
  @ApiOperation({ summary: "Unsave a business" })
  unsave(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.setSaved(user, "BUSINESS", id, false);
  }

  @Put("businesses/:id/follow")
  @Audience("USER")
  @ApiOperation({ summary: "Follow a business" })
  follow(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.setFollowing(user, id, true);
  }

  @Delete("businesses/:id/follow")
  @Audience("USER")
  @ApiOperation({ summary: "Unfollow a business" })
  unfollow(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.setFollowing(user, id, false);
  }

  @Get("businesses/:id/followers")
  @Audience("USER")
  @ApiOperation({ summary: "Followers of my business (names and dates only)" })
  followers(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.followers(user, id);
  }

  @Get("listings/:id")
  @Audience("USER")
  @ApiOperation({ summary: "Whether I saved this post" })
  async listingState(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return { saved: await this.engagement.isListingSaved(user, id) };
  }

  @Put("listings/:id/save")
  @Audience("USER")
  @ApiOperation({ summary: "Save a post" })
  saveListing(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.setSaved(user, "LISTING", id, true);
  }

  @Delete("listings/:id/save")
  @Audience("USER")
  @ApiOperation({ summary: "Unsave a post" })
  unsaveListing(@CurrentUser() user: Principal, @Param("id", ParseUUIDPipe) id: string) {
    return this.engagement.setSaved(user, "LISTING", id, false);
  }

  @Get("saved")
  @Audience("USER")
  @ApiOperation({ summary: "My saved businesses and posts" })
  saved(@CurrentUser() user: Principal) {
    return this.engagement.listSaved(user);
  }

  @Delete("saved")
  @Audience("USER")
  @ApiOperation({ summary: "Clear my saved list" })
  clearSaved(@CurrentUser() user: Principal) {
    return this.engagement.clearSaved(user);
  }

  @Get("following")
  @Audience("USER")
  @ApiOperation({ summary: "Businesses I follow" })
  following(@CurrentUser() user: Principal) {
    return this.engagement.listFollowing(user);
  }
}
