import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ReportReason, ReportStatus, ReportTargetType } from "@prisma/client";
import { IsBoolean, IsEnum, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from "class-validator";
import { DateRangeQueryDto } from "../../common/dto/pagination.dto";
import { MODERATION_ACTIONS, ModerationActionType } from "../report-reasons";

export class CreateReportDto {
  @ApiProperty({ enum: ReportTargetType })
  @IsEnum(ReportTargetType)
  targetType: ReportTargetType;

  @ApiProperty({ format: "uuid" })
  @IsUUID()
  targetId: string;

  @ApiProperty({ enum: ReportReason })
  @IsEnum(ReportReason)
  reason: ReportReason;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ListReportsQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional({ enum: ReportTargetType })
  @IsOptional()
  @IsEnum(ReportTargetType)
  targetType?: ReportTargetType;

  @ApiPropertyOptional({ enum: ReportReason })
  @IsOptional()
  @IsEnum(ReportReason)
  reason?: ReportReason;

  @ApiPropertyOptional({ enum: ["A", "B"], description: "Only items whose open reports reached Threshold A (REPORT_THRESHOLD_A) or B (REPORT_THRESHOLD_B)" })
  @IsOptional()
  @IsIn(["A", "B"])
  threshold?: "A" | "B";

  @ApiPropertyOptional({ description: "Country code of the reported target (business location, or the account's country)" })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  country?: string;

  @ApiPropertyOptional({ description: "Only reports filed against this target (use with targetType)" })
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @ApiPropertyOptional({ description: "Sort by createdAt, status, targetType or reason. The queue defaults to oldest first.", default: "asc", enum: ["asc", "desc"] })
  @IsOptional()
  @IsIn(["asc", "desc"])
  sortOrder: "asc" | "desc" = "asc";
}

export class UpdateReportDto {
  @ApiPropertyOptional({ description: "Assign the report to me." })
  @IsOptional()
  @IsBoolean()
  assignToMe?: boolean;

  @ApiPropertyOptional({ enum: ["UNDER_REVIEW"], description: "Start (or resume) the review. Decisions go through POST /reports/:id/actions." })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;
}

export class ReportActionDto {
  @ApiProperty({ enum: MODERATION_ACTIONS })
  @IsIn(MODERATION_ACTIONS)
  action: ModerationActionType;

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
