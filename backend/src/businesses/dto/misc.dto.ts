import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { BusinessMemberRole } from "@prisma/client";
import { IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Min, MaxLength, MinLength } from "class-validator";

export class ChangePlanDto {
  @IsIn(["FREE", "PAID"])
  plan: "FREE" | "PAID";
}

export class DeleteBusinessDto {
  @ApiProperty({ description: "The business name typed exactly, to confirm deletion" })
  @IsString()
  @MaxLength(100)
  confirmName!: string;
}

export class ReasonDto {
  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

export class OptionalNoteDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AddMemberDto {
  @ApiProperty({ description: "Email of an existing NAAMPATA account" })
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: [BusinessMemberRole.MANAGER, BusinessMemberRole.STAFF] })
  @IsEnum(BusinessMemberRole)
  @IsIn([BusinessMemberRole.MANAGER, BusinessMemberRole.STAFF])
  role!: BusinessMemberRole;
}

export class UpdateMemberDto {
  @ApiProperty({ enum: [BusinessMemberRole.MANAGER, BusinessMemberRole.STAFF] })
  @IsEnum(BusinessMemberRole)
  @IsIn([BusinessMemberRole.MANAGER, BusinessMemberRole.STAFF])
  role!: BusinessMemberRole;
}

export class CreateCategoryDto {
  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateCategoryDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ format: "uuid" })
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
