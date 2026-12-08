import { ApiProperty } from "@nestjs/swagger";
import { ReasonRequiredDto } from "../../common/dto/reason.dto";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsString, MaxLength, MinLength } from "class-validator";

export class ListEntryDto extends ReasonRequiredDto {
  @ApiProperty({ maxLength: 120, example: "example.com" })
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  value: string;
}

export class ReasonsDto {
  @ApiProperty({ type: [String], description: "The whole reason list, in order (1 to 30 reasons)" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  reasons: string[];
}

export class TemplateDto {
  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  subject: string;

  @ApiProperty({ maxLength: 10000 })
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  body: string;
}

export class PublishLegalDto extends ReasonRequiredDto {
  @ApiProperty({ enum: ["material", "small"] })
  @IsIn(["material", "small"])
  change: "material" | "small";

  @ApiProperty({ maxLength: 200000 })
  @IsString()
  @MinLength(1)
  @MaxLength(200000)
  body: string;
}

export class EmergencyDto extends ReasonRequiredDto {
  @ApiProperty({ description: "true pauses the switch, false restarts it" })
  @IsBoolean()
  paused: boolean;
}

export class RemoveEntryDto extends ReasonRequiredDto {}

/** Ids come from the panel (for example `action:remove` or `tpl-removal`); only letters, digits, `:`, `_` and `-` are accepted. */
export const DOC_ID = /^[a-z0-9][a-z0-9:_-]{0,60}$/i;
