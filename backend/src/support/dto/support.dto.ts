import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { TicketState } from "@prisma/client";
import { Transform } from "class-transformer";
import { ArrayMaxSize, IsArray, IsEmail, IsEnum, IsIn, IsOptional, IsString, IsUUID, IsUrl, MaxLength, MinLength, ValidateIf } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class CreateTicketDto {
  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @ApiProperty()
  @IsEmail()
  @MaxLength(254)
  @Transform(({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value))
  email: string;

  @ApiProperty({ description: "One of the configured topics (SUPPORT_TOPICS)." })
  @IsString()
  @MaxLength(60)
  topic: string;

  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  subject: string;

  @ApiProperty({ maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  message: string;
}

export class ListTicketsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TicketState })
  @IsOptional()
  @IsEnum(TicketState)
  state?: TicketState;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  topic?: string;

  @ApiPropertyOptional({ description: "Admin only. Matches subject, name, email or ticket number." })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class AddMessageDto {
  @ApiProperty({ maxLength: 5000, description: "Users: up to 2000 characters. Support agents: up to 5000." })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body: string;

  @ApiPropertyOptional({ type: [String], maxItems: 5, description: "Support agents only: image links." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUrl({ protocols: ["https"], require_protocol: true }, { each: true })
  attachmentUrls?: string[];
}

export class UpdateTicketDto {
  @ApiPropertyOptional({ enum: ["CLOSED"], description: "Close the ticket. Closed is final." })
  @IsOptional()
  @IsIn(["CLOSED"])
  state?: "CLOSED";

  @ApiPropertyOptional({ format: "uuid", nullable: true, description: "Assign to an admin, or null to unassign." })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUUID()
  assignedAdminId?: string | null;
}
