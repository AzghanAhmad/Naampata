import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ListingKind } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsDate, IsEnum, IsObject, IsOptional, IsString, IsUUID, IsUrl, Matches, MaxLength, MinLength } from "class-validator";

/** Fields shared by create and update. Dates are optional here; kind-specific rules run in the service. */
export class ListingFieldsDto {
  @ApiPropertyOptional({ format: "uuid", description: "Listing category (must match the kind)" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: "CITY", description: "How far the post reaches" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  reachLevel?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reachPlace?: string;

  @ApiPropertyOptional({ type: [String], description: "NATIONAL: one ISO country code. WORLDWIDE: the countries picked; empty means anywhere in the world" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(250)
  @IsString({ each: true })
  @Matches(/^[A-Za-z]{2}$/, { each: true, message: "Each country must be a two-letter code" })
  reachCountries?: string[];

  @ApiPropertyOptional({ maxLength: 100, description: "A city typed by the owner when it was not in the list" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reachCityOther?: string;

  @ApiPropertyOptional({ type: String, format: "date-time" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  visibleFrom?: Date;

  @ApiPropertyOptional({ type: String, format: "date-time" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  visibleUntil?: Date;

  @ApiPropertyOptional({ type: String, format: "date-time" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startsAt?: Date;

  @ApiPropertyOptional({ type: String, format: "date-time" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endsAt?: Date;

  @ApiPropertyOptional({ type: [String], description: "Up to 10 search words, one word and 30 letters at most each" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  @Matches(/^\S+$/, { each: true, message: "Each search word must be a single word" })
  searchTerms?: string[];

  @ApiPropertyOptional({ type: [String], description: "Up to 10 image URLs; the first is the cover" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  // http is accepted for local development uploads (http://localhost); production uploads are https.
  @IsUrl({ protocols: ["https", "http"], require_protocol: true, require_tld: false }, { each: true })
  images?: string[];

  @ApiPropertyOptional({ description: "Kind-specific fields: price, venue, bidding method, opportunity type, and so on" })
  @IsOptional()
  @IsObject()
  details?: Record<string, unknown>;
}

export class CreateListingDto extends ListingFieldsDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  businessId!: string;

  @ApiProperty({ enum: ListingKind })
  @IsEnum(ListingKind)
  kind!: ListingKind;

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title!: string;

  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  description!: string;

  @ApiPropertyOptional({ description: "Save as DRAFT instead of sending it on (PENDING)" })
  @IsOptional()
  @IsBoolean()
  draft?: boolean;
}

export class UpdateListingDto extends ListingFieldsDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ description: "Send a DRAFT on (becomes PENDING)" })
  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}
