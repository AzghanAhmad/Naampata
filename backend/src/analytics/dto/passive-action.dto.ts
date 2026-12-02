import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsString, MaxLength, MinLength } from "class-validator";

export class PassiveActionDto {
  @ApiProperty({ enum: ["add_language", "remove_suggestion"] })
  @IsIn(["add_language", "remove_suggestion"])
  kind: "add_language" | "remove_suggestion";

  @ApiProperty({ maxLength: 120 })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  value: string;
}
