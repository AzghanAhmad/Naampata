import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";
import { SearchSort } from "../search.types";

const toBool = ({ value }: { value: unknown }) => (value === undefined || value === "" ? undefined : value === true || value === "true" || value === "1");
const toList = ({ value }: { value: unknown }) => (typeof value === "string" ? value.split(",").map((v) => v.trim()).filter(Boolean) : value);

/** Repeated params (`amenities=a&amenities=b`); values may contain commas, so a single value is never split. */
const toMulti = ({ value }: { value: unknown }) => (typeof value === "string" ? [value] : value);

export const DEFAULT_RADIUS_KM = 25;

export class SearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ maxLength: 100, description: "What the person typed" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Includes every child category" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ example: "PK" })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  cityId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Region (admin1) id: every business in a city of this region (Rulebook 4.11.4.2)" })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  lat?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  lng?: number;

  @ApiPropertyOptional({ default: DEFAULT_RADIUS_KM, description: "Shrinks the Nearby group only" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(500)
  radiusKm: number = DEFAULT_RADIUS_KM;

  @ApiPropertyOptional({ type: String, example: "$,$$", description: "Comma separated price ranges" })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(20, { each: true })
  priceRange?: string[];

  @ApiPropertyOptional({ description: "Only businesses open right now" })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  openNow?: boolean;

  @ApiPropertyOptional({ description: "Online now chip: open right now by the listing's own hours and time zone" })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  onlineNow?: boolean;

  @ApiPropertyOptional({ maxLength: 60, description: "Part of the area name" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  area?: string;

  @ApiPropertyOptional({ type: [String], description: "Every listed amenity must be offered" })
  @IsOptional()
  @Transform(toMulti)
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  amenities?: string[];

  @ApiPropertyOptional({ type: [String], description: "How they work: any of these" })
  @IsOptional()
  @Transform(toMulti)
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  workModes?: string[];

  @ApiPropertyOptional({ type: [String], description: "Who they sell to: any of these" })
  @IsOptional()
  @Transform(toMulti)
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  sellsTo?: string[];

  @ApiPropertyOptional({ enum: [5, 10], description: "Minimum years in business" })
  @IsOptional()
  @Type(() => Number)
  @IsIn([5, 10])
  experience?: number;

  @ApiPropertyOptional({ default: true, description: "OFF returns the Nearby group only" })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  includeOtherCities: boolean = true;

  @ApiPropertyOptional({ enum: SearchSort, default: SearchSort.RELEVANCE })
  @IsOptional()
  @IsEnum(SearchSort)
  sort: SearchSort = SearchSort.RELEVANCE;
}

export class SuggestQueryDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q!: string;

  @ApiPropertyOptional({ example: "PK" })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;
}
