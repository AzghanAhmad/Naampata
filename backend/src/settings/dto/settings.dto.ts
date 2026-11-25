import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsDefined, IsOptional, IsString, MaxLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class ListSettingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "Search by setting name" })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @ApiPropertyOptional({ description: "Group, for example admin, appeals, support" })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  group?: string;
}

export class UpdateSettingDto {
  @ApiProperty({ description: "New value: a whole number, or a list of text values for list settings", example: 5 })
  @IsDefined()
  value: unknown;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class PreviewQueryDto {
  @ApiPropertyOptional({ description: "true returns old and new value without saving" })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true")
  @IsBoolean()
  preview?: boolean;
}

export class RestoreSettingDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
