import { ApiPropertyOptional } from "@nestjs/swagger";
import { AlertSeverity, AlertStatus } from "@prisma/client";
import { IsBoolean, IsEnum, IsObject, IsOptional } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class ListAlertsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AlertStatus })
  @IsOptional()
  @IsEnum(AlertStatus)
  status?: AlertStatus;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;
}

export class UpdateAlertRuleDto {
  @ApiPropertyOptional({ type: Object, example: { items: 30 }, description: "Rule thresholds; numeric values only" })
  @IsOptional()
  @IsObject()
  threshold?: Record<string, number>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ enum: AlertSeverity })
  @IsOptional()
  @IsEnum(AlertSeverity)
  severity?: AlertSeverity;
}
