import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsString, IsUUID, MaxLength, MinLength } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class StartChatDto {
  @ApiProperty({ description: "The business to chat with" })
  @IsUUID()
  businessId!: string;

  @ApiProperty({ example: "Hello, are you open on Sunday?" })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;
}

export class SendMessageDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;
}
