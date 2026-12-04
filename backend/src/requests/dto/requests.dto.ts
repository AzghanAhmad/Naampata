import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsIn, IsUrl, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength } from "class-validator";
import { Transform, Type } from "class-transformer";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export const REQUEST_SCOPES = ["LOCAL", "NATIONAL", "INTERNATIONAL"] as const;
export type RequestScope = (typeof REQUEST_SCOPES)[number];

export class CreateRequestDto {
  @ApiProperty({ example: "Piano tuning for an upright piano" })
  @Transform(trim)
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  title!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  description!: string;

  @ApiPropertyOptional({ description: "Business category the request is about (the first of categoryIds)" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ type: [String], description: "Up to 3 categories; businesses in any of them, or in their sub-categories, are matched" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsUUID("all", { each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({ description: "City the work is needed in (the first of cityIds)" })
  @IsOptional()
  @IsUUID()
  cityId?: string;

  @ApiPropertyOptional({ type: [String], description: "Up to 3 cities" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsUUID("all", { each: true })
  cityIds?: string[];

  @ApiPropertyOptional({ example: "PK", description: "Country; businesses anywhere in it are matched when the scope is NATIONAL" })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ enum: REQUEST_SCOPES, description: "Defaults to LOCAL with a city, NATIONAL with only a country, else INTERNATIONAL" })
  @IsOptional()
  @IsIn(REQUEST_SCOPES)
  scope?: RequestScope;

  @ApiPropertyOptional({ example: 50, description: "LOCAL only: also match businesses within this many km of the city centre" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  radiusKm?: number;

  @ApiPropertyOptional({ example: "PKR 5,000" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  budget?: string;

  @ApiPropertyOptional({ type: [String], description: "Up to 3 photo URLs returned by POST /uploads (optional)" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsUrl({ require_protocol: true, protocols: ["http", "https"], require_tld: false }, { each: true })
  @MaxLength(500, { each: true })
  photos?: string[];
}

export const FEED_TABS = ["NEW", "RESPONDED", "CLOSED", "DISMISSED", "SENT"] as const;
export type FeedTab = (typeof FEED_TABS)[number];

export class FeedQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "The business to read the feed for; defaults to the caller's own." })
  @IsOptional()
  @IsUUID()
  businessId?: string;

  @ApiPropertyOptional({ enum: FEED_TABS, default: "NEW" })
  @IsOptional()
  @IsIn(FEED_TABS)
  tab?: FeedTab;
}

export class RespondRequestDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message!: string;

  @ApiPropertyOptional({ description: "The business responding; defaults to the caller's own." })
  @IsOptional()
  @IsUUID()
  businessId?: string;
}

export class LeadActionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  businessId?: string;
}
