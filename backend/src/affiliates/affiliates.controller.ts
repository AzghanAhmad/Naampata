import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsObject, IsOptional, IsString, MaxLength } from "class-validator";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { AffiliatesService } from "./affiliates.service";

class ReasonDto {
  @IsString()
  @MaxLength(500)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

class StateDto extends ReasonDto {
  /** The screens send { kind: "stop" | "close" | "restart" | "approve" }. */
  @IsObject()
  action: { kind: string };
}

class MarkPaidDto extends ReasonDto {
  @IsString()
  @MaxLength(120)
  bankReference: string;
}

@ApiTags("Affiliates")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/affiliates")
export class AffiliatesController {
  constructor(private readonly affiliates: AffiliatesService) {}

  @Get("summary")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  summary() {
    return this.affiliates.summary();
  }

  @Get("tax-set")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  @ApiOperation({ summary: "Payouts here are gross; tax is handled outside the platform, so marking paid is never blocked" })
  taxSet() {
    return true;
  }

  @Get("watch")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  watch() {
    return [];
  }

  @Get("reports")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  reports() {
    return [];
  }

  @Get("payouts")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  payouts(@Query("month") month?: string) {
    return this.affiliates.payouts(month);
  }

  @Get("payouts/:id")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  payout(@Param("id", ParseUUIDPipe) id: string) {
    return this.affiliates.payout(id);
  }

  @Post("payouts/:id/mark-paid")
  @HttpCode(200)
  @Permissions(PERMISSIONS.AFFILIATE_PAYOUT)
  markPaid(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: MarkPaidDto, @ClientInfo() client: ClientInfoValue) {
    return this.affiliates.markPaid(me, id, dto.bankReference, dto.reason, dto.note, client);
  }

  @Post("payouts/:id/hold")
  @HttpCode(200)
  @Permissions(PERMISSIONS.AFFILIATE_PAYOUT)
  hold(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.affiliates.hold(me, id, "hold", dto.reason, dto.note, client);
  }

  @Post("payouts/:id/release")
  @HttpCode(200)
  @Permissions(PERMISSIONS.AFFILIATE_PAYOUT)
  release(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReasonDto, @ClientInfo() client: ClientInfoValue) {
    return this.affiliates.hold(me, id, "release", dto.reason, dto.note, client);
  }

  @Get()
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  list(@Query("q") q?: string, @Query("state") state?: string) {
    return this.affiliates.list({ q, state });
  }

  @Get(":id")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.affiliates.get(id);
  }

  @Get(":id/audit")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  audit(@Param("id", ParseUUIDPipe) id: string) {
    return this.affiliates.audited(id);
  }

  @Get(":id/payouts")
  @Permissions(PERMISSIONS.AFFILIATE_READ)
  payoutsOf(@Param("id", ParseUUIDPipe) id: string) {
    return this.affiliates.payouts(undefined, id);
  }

  @Post(":id/state")
  @HttpCode(200)
  @Permissions(PERMISSIONS.AFFILIATE_MANAGE)
  @ApiOperation({ summary: "Approve, stop, close or restart an affiliate" })
  state(@CurrentUser() me: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: StateDto, @ClientInfo() client: ClientInfoValue) {
    return this.affiliates.changeState(me, id, dto.action.kind, dto.reason, dto.note, client);
  }
}
