import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, IsUrl, IsUUID, MaxLength, MinLength } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class StartChatDto {
  @ApiProperty({ description: "The business to chat with" })
  @IsUUID()
  businessId!: string;

  @ApiPropertyOptional({ example: "Hello, are you open on Sunday?", minLength: 1, maxLength: 1000, description: "Required unless imageUrl is given" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text?: string;

  @ApiPropertyOptional({ maxLength: 2048, description: "One photo uploaded through POST /uploads. Required unless text is given" })
  @IsOptional()
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  @MaxLength(2048)
  imageUrl?: string;
}

export class SendMessageDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 1000, description: "Required unless imageUrl is given" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text?: string;

  @ApiPropertyOptional({ maxLength: 2048, description: "One photo uploaded through POST /uploads. Required unless text is given" })
  @IsOptional()
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  @MaxLength(2048)
  imageUrl?: string;
}
