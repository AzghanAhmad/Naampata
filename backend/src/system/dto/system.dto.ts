import { ApiProperty } from "@nestjs/swagger";
import { ReasonRequiredDto } from "../../common/dto/reason.dto";
import { IsString, IsUUID, Matches, MaxLength, MinLength } from "class-validator";

/** Rate limits an admin may override for one account (S 11.1.1; names from Rulebook 7.8). */
export const OVERRIDABLE_LIMITS = [
  "SEARCHES_PER_MINUTE_ACCOUNT",
  "REPORTS_PER_DAY",
  "APPEALS_PER_DAY",
  "REQUESTS_PER_DAY_FREE",
  "REQUESTS_PER_DAY_PAID",
  "IMAGE_UPLOADS_PER_HOUR",
  "CHAT_MESSAGES_PER_MINUTE",
  "CHAT_NEW_PER_DAY",
  "IDENTICAL_TEXT_PER_DAY",
  "PIN_MAP_LOADS_PER_DAY",
] as const;

export class CreateRateOverrideDto {
  @ApiProperty({ description: "The account (app user) the override is for" })
  @IsUUID()
  accountId: string;

  @ApiProperty({ enum: OVERRIDABLE_LIMITS })
  @IsString()
  @Matches(new RegExp(`^(${OVERRIDABLE_LIMITS.join("|")})$`), { message: "This limit cannot be overridden." })
  limit: string;

  @ApiProperty({ description: "New value, a whole number above 0", example: "120" })
  @IsString()
  @Matches(/^[1-9]\d{0,8}$/, { message: "Enter a whole number above 0." })
  value: string;

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class MapKeyRestrictionsDto extends ReasonRequiredDto {
  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  restrictions: string;
}

export class EndRateOverrideDto extends ReasonRequiredDto {}
