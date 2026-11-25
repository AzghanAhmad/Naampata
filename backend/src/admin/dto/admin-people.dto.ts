import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AdminStatus } from "@prisma/client";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsEmail, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";
import { PaginationQueryDto } from "../../common/dto/pagination.dto";

export class ListAdminPeopleQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AdminStatus })
  @IsOptional()
  @IsEnum(AdminStatus)
  state?: AdminStatus;

  @ApiPropertyOptional({ description: "Role id" })
  @IsOptional()
  @IsUUID()
  role?: string;

  @ApiPropertyOptional({ description: "Search name or email" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CreateAdminPersonDto {
  @ApiProperty({ maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: "person@naampata.com" })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ type: [String], description: "Role ids (admin scope)" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  roleIds: string[];
}

export class ChangeAdminRolesDto {
  @ApiProperty({ type: [String], description: "The complete set of role ids the person will hold" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  roleIds: string[];
}

export class AdminActionReasonDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
