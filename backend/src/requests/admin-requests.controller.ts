import { Controller, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import { RequestsService } from "./requests.service";

@ApiTags("Admin requests")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/requests")
export class AdminRequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Post("rematch")
  @Permissions(PERMISSIONS.BUSINESS_UPDATE)
  @ApiOperation({ summary: "Run matching again for every open request; businesses already matched keep their lead and its state" })
  rematch() {
    return this.requests.rematch();
  }

  @Post(":id/rematch")
  @Permissions(PERMISSIONS.BUSINESS_UPDATE)
  @ApiOperation({ summary: "Run matching again for one open request" })
  rematchOne(@Param("id", ParseUUIDPipe) id: string) {
    return this.requests.rematch({ requestId: id });
  }
}
