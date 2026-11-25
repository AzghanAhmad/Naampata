import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { BusinessLocationDto } from "./location.dto";
import { HoursRowDto } from "./hours.dto";
import { AddMediaDto } from "./media.dto";

/** Fields the owner may set on creation and later edit. Shared by create and update through inheritance. */
export class BusinessFieldsDto {
  @ApiPropertyOptional({ maxLength: 150, description: "One line about what the business does" })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  tagline?: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ()-]{6,20}$/, { message: "contactPhone must be a valid phone number" })
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 ()-]{6,20}$/, { message: "whatsapp must be a valid phone number" })
  whatsapp?: string;

  @ApiPropertyOptional({ example: "https://example.com" })
  @IsOptional()
  @IsUrl({ protocols: ["http", "https"], require_protocol: true })
  @MaxLength(300)
  website?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  languages?: string[];

  @ApiPropertyOptional({ type: [String], description: "Up to 25 products, 3 to 50 characters each" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25)
  @IsString({ each: true })
  @MinLength(3, { each: true })
  @MaxLength(50, { each: true })
  products?: string[];

  @ApiPropertyOptional({ example: "$$" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  priceRange?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1800)
  @Max(2100)
  yearEstablished?: number;

  @ApiPropertyOptional({ type: [String], example: ["WALK_IN", "DELIVERY"] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  operatingModes?: string[];

  @ApiPropertyOptional({ description: "Free-form service area description (extensible JSON)" })
  @IsOptional()
  serviceArea?: Record<string, unknown>;
}

export class CreateBusinessDto extends BusinessFieldsDto {
  @ApiProperty({ maxLength: 100, description: "Exactly as customers know it" })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @ApiProperty({ type: BusinessLocationDto })
  @ValidateNested()
  @Type(() => BusinessLocationDto)
  location!: BusinessLocationDto;

  @ApiPropertyOptional({ type: [HoursRowDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => HoursRowDto)
  hours?: HoursRowDto[];

  @ApiPropertyOptional({ type: [AddMediaDto], description: "Logo, cover and gallery photo URLs" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AddMediaDto)
  media?: AddMediaDto[];

  @ApiPropertyOptional({ description: "Save as DRAFT instead of sending for review" })
  @IsOptional()
  @IsBoolean()
  draft?: boolean;
}
