import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { MediaKind } from "@prisma/client";
import { IsEnum, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from "class-validator";

/** Only the URL is stored. Files are uploaded first through POST /uploads, or hosted elsewhere over https. */
export class AddMediaDto {
  @ApiProperty({ enum: MediaKind })
  @IsEnum(MediaKind)
  kind!: MediaKind;

  @ApiProperty({ example: "https://cdn.example.com/photo.jpg" })
  // http is allowed only so local development uploads (http://localhost) work; the service rejects it in production.
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false })
  @MaxLength(2048)
  url!: string;

  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  alt?: string;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  sortOrder?: number;
}
