import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class PlacesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ maxLength: 60, description: "Name contains (case-insensitive)" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Only cities of this region" })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional({ maxLength: 80, description: "Only cities of this region: a region id or its name" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  region?: string;

  @ApiPropertyOptional({ maxLength: 80, description: "Exact city slug" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  slug?: string;
}

export class CreateCountryDto {
  @ApiProperty({ example: "PK" })
  @IsString()
  @Length(2, 2)
  @Matches(/^[A-Za-z]{2}$/, { message: "code must be two letters" })
  code!: string;

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

export class UpdateCountryDto {
  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

export class CreateRegionDto {
  @ApiProperty({ example: "PK" })
  @IsString()
  @Length(2, 2)
  countryCode!: string;

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

export class UpdateRegionDto {
  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
}

export class CreateCityDto {
  @ApiProperty({ example: "PK" })
  @IsString()
  @Length(2, 2)
  countryCode!: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ description: "Search radius in kilometres" })
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(500)
  radiusKm?: number;

  @ApiPropertyOptional({ example: "Asia/Karachi" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  timeZone?: string;
}

export class UpdateCityDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  regionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0.1)
  @Max(500)
  radiusKm?: number;

  @ApiPropertyOptional({ description: "True when an admin set the radius by hand, so imports keep it" })
  @IsOptional()
  @IsBoolean()
  radiusIsManual?: boolean;

  @ApiPropertyOptional({ description: "Hide the city everywhere. Super Admin only." })
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class CreateAreaDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  cityId!: string;

  @ApiProperty({ maxLength: 60 })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;
}

export class UpdateAreaDto {
  @ApiPropertyOptional({ maxLength: 60 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class NearestCityQueryDto {
  @ApiProperty({ example: 24.8607 })
  @Type(() => Number)
  @IsLatitude()
  lat!: number;

  @ApiProperty({ example: 67.0011 })
  @Type(() => Number)
  @IsLongitude()
  lng!: number;
}
