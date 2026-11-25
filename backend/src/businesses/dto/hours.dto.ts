import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, Min, ValidateNested } from "class-validator";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class HoursRowDto {
  @ApiProperty({ minimum: 0, maximum: 6, description: "0 = Sunday" })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  open24h?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  closed?: boolean;

  @ApiPropertyOptional({ example: "09:00" })
  @IsOptional()
  @IsString()
  @Matches(HHMM, { message: "opensAt must be HH:mm" })
  opensAt?: string;

  @ApiPropertyOptional({ example: "18:00" })
  @IsOptional()
  @IsString()
  @Matches(HHMM, { message: "closesAt must be HH:mm" })
  closesAt?: string;

  @ApiPropertyOptional({ example: "Asia/Karachi", description: "IANA time zone" })
  @IsOptional()
  @IsString()
  timeZone?: string;
}

/** Replaces the whole weekly schedule (a day may appear more than once for split shifts). */
export class ReplaceHoursDto {
  @ApiProperty({ type: [HoursRowDto] })
  @IsArray()
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => HoursRowDto)
  hours!: HoursRowDto[];
}
