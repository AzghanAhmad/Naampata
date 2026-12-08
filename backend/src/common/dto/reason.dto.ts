import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

/** Client point 29: an admin mutation carries a reason (3 to 500 chars) that is stored in the audit row. */
export class ReasonRequiredDto {
  @ApiProperty({ minLength: 3, maxLength: 500, description: "Why the admin does this. Stored in the audit row." })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
