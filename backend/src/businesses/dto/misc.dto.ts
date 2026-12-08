import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { BusinessMemberRole } from "@prisma/client";
import { IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Min, MaxLength, MinLength, Matches } from "class-validator";
import { ReasonRequiredDto } from "../../common/dto/reason.dto";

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

/** Approve and restore need a reason like every other admin action (AP 4.4). */
export class ApproveDto {
  @ApiProperty({ minLength: 3, maxLength: 500, description: "Why the admin approves or restores. Stored in the audit row." })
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

export class CreateCategoryDto extends ReasonRequiredDto {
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

export class UpdateCategoryDto extends ReasonRequiredDto {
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

export class PhoneReportDto {
  @ApiProperty({ description: "PHONE, WHATSAPP or EXTRA:<index>", example: "PHONE" })
  @IsString()
  @Matches(/^(PHONE|WHATSAPP|EXTRA:\d{1,2})$/)
  numberKey!: string;

  @ApiProperty({ enum: ["WRONG_NUMBER", "NOT_THIS_BUSINESS", "SPAM_OR_SCAM", "OTHER"] })
  @IsIn(["WRONG_NUMBER", "NOT_THIS_BUSINESS", "SPAM_OR_SCAM", "OTHER"])
  reason!: "WRONG_NUMBER" | "NOT_THIS_BUSINESS" | "SPAM_OR_SCAM" | "OTHER";

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class PhoneDecisionDto {
  @ApiProperty()
  @IsUUID()
  businessId!: string;

  @ApiProperty({ example: "+923001234567" })
  @IsString()
  @MaxLength(20)
  number!: string;

  @ApiProperty({ enum: ["RESTORE", "KEEP_HIDDEN"] })
  @IsIn(["RESTORE", "KEEP_HIDDEN"])
  decision!: "RESTORE" | "KEEP_HIDDEN";

  @ApiProperty({ minLength: 3, maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
