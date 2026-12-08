import { Body, Controller, Delete, Get, Param, Put, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { IsInt, IsString, Length, Max, Min } from "class-validator";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions, Public } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { ReasonRequiredDto } from "../common/dto/reason.dto";
import { StorePricesService } from "./store-prices.service";

class StorePriceDto extends ReasonRequiredDto {
  @IsString() @Length(3, 3) currency: string;
  @IsInt() @Min(1) @Max(100_000_000) monthlyMinor: number;
  @IsInt() @Min(1) @Max(100_000_000) yearlyMinor: number;
}

@ApiTags("Plans")
@Controller("plans")
export class PlanPricesController {
  constructor(private readonly prices: StorePricesService) {}

  @Public()
  @Get("prices")
  @ApiOperation({ summary: "Saved store copy of the Paid Plan price for a country, or price null when none is saved" })
  @ApiOkResponse({ description: "{ countryCode, price: { currency, monthlyMinor, yearlyMinor, savePercent, savedAt } | null }" })
  lookup(@Query("country") country?: string) {
    return this.prices.lookup(country);
  }
}

@ApiTags("Admin store prices")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/store-prices")
export class AdminStorePricesController {
  constructor(private readonly prices: StorePricesService) {}

  @Get()
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "All saved store prices" })
  list() {
    return this.prices.list();
  }

  @Put(":country")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Save or replace the store copy for a country (logged)" })
  save(@CurrentUser() me: Principal, @Param("country") country: string, @Body() dto: StorePriceDto, @ClientInfo() client: ClientInfoValue) {
    return this.prices.upsert(me, country, dto, client);
  }

  @Delete(":country")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Remove the saved copy for a country (logged)" })
  remove(@CurrentUser() me: Principal, @Param("country") country: string, @Body() dto: ReasonRequiredDto, @ClientInfo() client: ClientInfoValue) {
    return this.prices.remove(me, country, dto.reason, client);
  }
}
