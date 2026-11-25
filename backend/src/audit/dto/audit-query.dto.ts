import { ApiPropertyOptional } from "@nestjs/swagger";
import { ActorType } from "@prisma/client";
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import { DateRangeQueryDto } from "../../common/dto/pagination.dto";

export class AuditQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ description: "Admin or user id" })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ enum: ActorType })
  @IsOptional()
  @IsEnum(ActorType)
  actorType?: ActorType;

  @ApiPropertyOptional({ description: "Part of the action name, e.g. SUSPENDED" })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  action?: string;

  @ApiPropertyOptional({ example: "Business" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  resourceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  resourceId?: string;
}
