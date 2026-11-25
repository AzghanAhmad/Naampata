import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsOptional } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class NotificationQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: "true: only unread notifications." })
  @IsOptional()
  @Transform(({ value }) => value === true || value === "true" || value === "1")
  @IsBoolean()
  unread?: boolean;
}
