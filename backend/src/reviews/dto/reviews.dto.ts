import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ReportReason } from "@prisma/client";
import { ArrayMaxSize, IsArray, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, IsUrl, Max, MaxLength, Min, MinLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

const URL_OPTS = { protocols: ["https", "http"], require_protocol: true, require_tld: false };

export class CreateReviewDto {
  @ApiPropertyOptional({ format: "uuid", description: "Review a business. Send this or listingId, not both." })
  @IsOptional()
  @IsUUID()
  businessId?: string;

  @ApiPropertyOptional({ format: "uuid", description: "Review an item. Send this or businessId, not both." })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 5 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUrl(URL_OPTS, { each: true })
  photoUrls?: string[];
}

export class UpdateReviewDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 5, description: "Replaces the current photos." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUrl(URL_OPTS, { each: true })
  photoUrls?: string[];
}

export const REVIEW_SORTS = ["newest", "highest", "lowest", "withPhotos"] as const;

export class ListReviewsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  businessId?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  listingId?: string;

  @ApiPropertyOptional({ enum: REVIEW_SORTS, default: "newest" })
  @IsOptional()
  @IsIn(REVIEW_SORTS as unknown as string[])
  sort?: (typeof REVIEW_SORTS)[number];
}

export class ReviewReplyDto {
  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  body: string;
}

export class ReportReviewDto {
  @ApiProperty({ enum: ReportReason })
  @IsEnum(ReportReason)
  reason: ReportReason;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ModerateReviewDto {
  @ApiProperty({ enum: ["REMOVE", "RESTORE"] })
  @IsIn(["REMOVE", "RESTORE"])
  action: "REMOVE" | "RESTORE";

  @ApiProperty({ description: "From the fixed list for the action (AP 4.4)." })
  @IsString()
  @MaxLength(100)
  reason: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class MyReviewsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ["CHECKING", "PUBLISHED", "REMOVED", "DELETED"] })
  @IsOptional()
  @IsIn(["CHECKING", "PUBLISHED", "REMOVED", "DELETED"])
  status?: "CHECKING" | "PUBLISHED" | "REMOVED" | "DELETED";
}
