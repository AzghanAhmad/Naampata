import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsString, MaxLength, MinLength } from "class-validator";
import { ReasonRequiredDto } from "../../common/dto/reason.dto";
import { ROLE_NAME_MAX } from "../role.constants";

export class CreateRoleDto extends ReasonRequiredDto {
  @ApiProperty({ maxLength: ROLE_NAME_MAX, example: "Regional Moderator" })
  @IsString()
  @MinLength(2)
  @MaxLength(ROLE_NAME_MAX)
  name: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @ApiProperty({ type: [String], example: ["review.read", "review.moderate"] })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  permissions: string[];
}

export class UpdateRoleDto extends ReasonRequiredDto {
  @ApiPropertyOptional({ maxLength: ROLE_NAME_MAX })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(ROLE_NAME_MAX)
  name?: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class SetRolePermissionsDto extends ReasonRequiredDto {
  @ApiProperty({ type: [String], description: "The complete permission set the role will hold" })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  permissions: string[];
}

export class RetireRoleDto extends ReasonRequiredDto {}
