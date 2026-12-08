import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { UserStatus } from "@prisma/client";
import { IsEnum, IsOptional, IsString, Length, MaxLength, MinLength } from "class-validator";
import { DateRangeQueryDto } from "../../common/dto/pagination.dto";

export class ListUsersQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;

  @ApiPropertyOptional({ description: "Two-letter country code" })
  @IsOptional()
  @IsString()
  @Length(2, 2)
  countryCode?: string;

  @ApiPropertyOptional({ description: "Search email or name" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class SuspendUserDto {
  @ApiProperty({ minLength: 3, maxLength: 500, description: "Reason from the fixed list or free text; required" })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class ActivateUserDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AddNoteDto {
  @ApiProperty({ minLength: 2, maxLength: 2000, description: "Internal note about the account. The person never sees it." })
  @IsString()
  @MinLength(2)
  @MaxLength(2000)
  body: string;
}

export class OpenChatDto {
  @ApiProperty({ minLength: 3, maxLength: 500, description: "Why the admin opens this conversation. Stored in the audit row." })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
