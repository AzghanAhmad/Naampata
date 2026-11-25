import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AppealStatus, ReportTargetType } from "@prisma/client";
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, IsUrl, MaxLength, MinLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class CreateAppealDto {
  @ApiProperty({ enum: ["BUSINESS", "LISTING", "REVIEW"] })
  @IsIn(["BUSINESS", "LISTING", "REVIEW"])
  targetType: ReportTargetType;

  @ApiProperty({ format: "uuid" })
  @IsUUID()
  targetId: string;

  @ApiProperty({ minLength: 1, maxLength: 1000 })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text: string;

  @ApiPropertyOptional({ type: [String], maxItems: 5 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUrl({ protocols: ["https", "http"], require_protocol: true }, { each: true })
  evidenceUrls?: string[];
}

export class ListAppealsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AppealStatus })
  @IsOptional()
  @IsEnum(AppealStatus)
  status?: AppealStatus;

  @ApiPropertyOptional({ enum: ["BUSINESS", "LISTING", "REVIEW"] })
  @IsOptional()
  @IsIn(["BUSINESS", "LISTING", "REVIEW"])
  targetType?: ReportTargetType;

  @ApiPropertyOptional({ enum: ["asc", "desc"], default: "asc", description: "Oldest first by default. Sort field: createdAt or status." })
  @IsOptional()
  @IsIn(["asc", "desc"])
  sortOrder: "asc" | "desc" = "asc";
}

export class UpdateAppealDto {
  @ApiPropertyOptional({ description: "Assign the appeal to me." })
  @IsOptional()
  @IsBoolean()
  assignToMe?: boolean;

  @ApiPropertyOptional({ description: "Start the review (Submitted to Under review)." })
  @IsOptional()
  @IsBoolean()
  startReview?: boolean;
}

export class AppealDecisionDto {
  @ApiProperty({ enum: ["UPHOLD", "OVERTURN"] })
  @IsIn(["UPHOLD", "OVERTURN"])
  decision: "UPHOLD" | "OVERTURN";

  @ApiProperty({ description: "Original decision correct, Original decision wrong, or New facts." })
  @IsString()
  @MaxLength(100)
  reason: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
