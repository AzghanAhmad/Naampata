import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CsamStatus } from "@prisma/client";
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CsamService } from "./csam.service";

class CsamListQueryDto {
  @IsOptional()
  @IsEnum(CsamStatus)
  status?: CsamStatus;
}

class CsamDecisionDto {
  @IsIn(["CONFIRM", "CLEAR"])
  decision: "CONFIRM" | "CLEAR";

  @IsString()
  @MaxLength(200)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  escalationNote?: string;
}

@ApiTags("CSAM queue")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/csam")
export class CsamController {
  constructor(private readonly csam: CsamService) {}

  @Get("cases")
  @Permissions(PERMISSIONS.CSAM_REVIEW)
  @ApiOperation({ summary: "CSAM cases, oldest first. Opening the list is audited; images are not included." })
  list(@CurrentUser() me: Principal, @Query() q: CsamListQueryDto, @ClientInfo() client: ClientInfoValue) {
    return this.csam.list(me, q.status, client);
  }

  @Get("count")
  @Permissions(PERMISSIONS.CSAM_REVIEW)
  @ApiOperation({ summary: "Number of open cases" })
  count() {
    return this.csam.openCount();
  }

  @Post("cases/:id/reveal")
  @HttpCode(200)
  @Permissions(PERMISSIONS.CSAM_REVIEW)
  @ApiOperation({ summary: "Reveal the image of one case (audited)" })
  reveal(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @ClientInfo() client: ClientInfoValue) {
    return this.csam.reveal(me, id, client);
  }

  @Post("cases/:id/decision")
  @HttpCode(200)
  @Permissions(PERMISSIONS.CSAM_REVIEW)
  @ApiOperation({ summary: "Confirm or clear a case, with a reason and an escalation note" })
  decide(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: CsamDecisionDto, @ClientInfo() client: ClientInfoValue) {
    return this.csam.decide(me, id, dto.decision, dto.reason, dto.escalationNote, client);
  }
}
