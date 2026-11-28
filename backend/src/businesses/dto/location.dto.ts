import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from "class-validator";

/** Where the business is (BL step 4). Coordinates come from the owner's map pin; no geocoding is done here. */
export class BusinessLocationDto {
  @ApiProperty({ example: "PK", description: "ISO 3166-1 alpha-2 country code" })
  @IsString()
  @Length(2, 2)
  countryCode!: string;

  @ApiPropertyOptional({ format: "uuid", description: "City from the places database" })
  @IsOptional()
  @IsUUID()
  cityId?: string;

  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MaxLength(100)
  cityName!: string;

  @ApiPropertyOptional({ maxLength: 60 })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  area?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  street?: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  landmark?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showStreetPublicly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ maxLength: 20 })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{0,4}$/, { message: "plusCode must be a valid Open Location Code, for example 86247722+22" })
  plusCode?: string;
}
