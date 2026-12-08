import { ApiPropertyOptional } from "@nestjs/swagger";
import { ListingKind, ListingStatus } from "@prisma/client";
import { Type } from "class-transformer";
import { IsDate, IsEnum, IsOptional, IsString, IsUUID, Length, MaxLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export enum ListingSort {
  NEWEST = "newest",
  ENDING_SOON = "endingSoon",
  STARTS_SOON = "startsSoon",
}

export class ListingQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ListingKind })
  @IsOptional()
  @IsEnum(ListingKind)
  kind?: ListingKind;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  businessId?: string;

  @ApiPropertyOptional({ example: "PK" })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  cityId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Only businesses in a city of this region" })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ type: String, format: "date-time", description: "Starts at or after" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startsFrom?: Date;

  @ApiPropertyOptional({ type: String, format: "date-time", description: "Starts at or before" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startsTo?: Date;

  @ApiPropertyOptional({ maxLength: 100, description: "Text in title, description, search words or business name" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ListingSort, default: ListingSort.NEWEST })
  @IsOptional()
  @IsEnum(ListingSort)
  sort: ListingSort = ListingSort.NEWEST;
}

export class MyListingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ListingKind })
  @IsOptional()
  @IsEnum(ListingKind)
  kind?: ListingKind;

  @ApiPropertyOptional({ enum: ListingStatus })
  @IsOptional()
  @IsEnum(ListingStatus)
  status?: ListingStatus;
}
