import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, IsUUID, Length, MaxLength, MinLength } from "class-validator";
import { Transform } from "class-transformer";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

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

  @ApiPropertyOptional({ description: "Business category the request is about" })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: "City the work is needed in" })
  @IsOptional()
  @IsUUID()
  cityId?: string;

  @ApiPropertyOptional({ example: "PK", description: "Country; businesses anywhere in it see the request when no city is given" })
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toUpperCase() : value))
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ example: "PKR 5,000" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  budget?: string;
}

export class FeedQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "The business to read the feed for; defaults to the caller's own." })
  @IsOptional()
  @IsUUID()
  businessId?: string;
}
