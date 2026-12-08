import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsLatitude, IsLongitude, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";
import { Type } from "class-transformer";

export class MovePinDto {
  @ApiProperty({ minimum: -90, maximum: 90 })
  @Type(() => Number)
  @IsLatitude()
  lat: number;

  @ApiProperty({ minimum: -180, maximum: 180 })
  @Type(() => Number)
  @IsLongitude()
  lng: number;

  @ApiProperty({ description: "Why the pin is moved. Required; the owner is told." })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class ChangeCategoryDto {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  categoryId: string;

  @ApiProperty({ description: "Why the category is corrected. Required; the owner is told." })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class AdjustDaysDto {
  @ApiProperty({ description: "Days to add (positive) or remove (negative). Never below the days already used." })
  @Type(() => Number)
  @IsInt()
  @Min(-3650)
  @Max(3650)
  delta: number;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
