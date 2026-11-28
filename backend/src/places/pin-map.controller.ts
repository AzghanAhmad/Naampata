import { Controller, HttpCode, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, CurrentUser } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { PinMapService } from "./pin-map.service";

@ApiTags("Places")
@ApiBearerAuth()
@Controller("places/pin-map-loads")
export class PinMapController {
  constructor(private readonly pinMap: PinMapService) {}

  @Post()
  @HttpCode(200)
  @Audience("USER")
  @ApiOperation({ summary: "Ask to open the web pin screen (Google Maps JavaScript). Counts one load against today's allowance." })
  @ApiResponse({ status: 200, description: "Allowed: { allowed, used, limit }." })
  @ApiResponse({ status: 429, description: "Today's allowance is used up (PIN_MAP_LOADS_PER_DAY, halved for accounts under 7 days)." })
  open(@CurrentUser() user: Principal) {
    return this.pinMap.registerLoad(user.id);
  }
}
