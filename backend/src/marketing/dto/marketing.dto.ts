import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { CampaignAudience } from "@prisma/client";
import { ArrayMaxSize, Equals, IsArray, IsEnum, IsInt, IsOptional, IsString, Length, Matches, Min, MaxLength, MinLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class CreateCampaignDto {
  @ApiProperty({ minLength: 1, maxLength: 100 })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subject: string;

  @ApiProperty({ minLength: 1, maxLength: 5000, description: "Plain text. Links must start with https://naampata.com." })
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body: string;

  @ApiPropertyOptional({ enum: CampaignAudience, default: CampaignAudience.ALL_OPTED_IN })
  @IsOptional()
  @IsEnum(CampaignAudience)
  audience?: CampaignAudience;

  @ApiPropertyOptional({ type: [String], description: "Two-letter country codes, for the COUNTRIES audience." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(250)
  @Matches(/^[A-Za-z]{2}$/, { each: true })
  audienceCountries?: string[];
}

export class UpdateCampaignDto {
  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subject?: string;

  @ApiPropertyOptional({ minLength: 1, maxLength: 5000 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body?: string;

  @ApiPropertyOptional({ enum: CampaignAudience })
  @IsOptional()
  @IsEnum(CampaignAudience)
  audience?: CampaignAudience;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(250)
  @Matches(/^[A-Za-z]{2}$/, { each: true })
  audienceCountries?: string[];
}

export class SendCampaignDto {
  @ApiProperty({ description: "Second confirmation. Must be true." })
  @Equals(true, { message: "Confirm the send." })
  confirm: boolean;

  @ApiProperty({ description: "The recipient count the panel showed. The send is refused if the audience changed." })
  @IsInt()
  @Min(0)
  expectedRecipients: number;
}

export class UnsubscribeDto {
  @ApiProperty({ description: "The signed token from the unsubscribe link." })
  @IsString()
  @Length(10, 600)
  token: string;
}

export class CampaignReportQueryDto extends PaginationQueryDto {}
