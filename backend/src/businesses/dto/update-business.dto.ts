import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";
import { BusinessFieldsDto } from "./create-business.dto";
import { BusinessLocationDto } from "./location.dto";

/** Whitelisted edit fields only: status, plan, slug and ratings can never be changed from here. */
export class UpdateBusinessDto extends BusinessFieldsDto {
  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ type: BusinessLocationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BusinessLocationDto)
  location?: BusinessLocationDto;

  @ApiPropertyOptional({ description: "For a DRAFT business: true sends it for review" })
  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}
