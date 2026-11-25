import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions, Public } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CategoriesService } from "./categories.service";
import { CreateCategoryDto, UpdateCategoryDto } from "./dto/misc.dto";

@ApiTags("Categories")
@ApiBearerAuth()
@Controller("categories")
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: "Business category tree" })
  @ApiResponse({ status: 200, description: "Root categories with nested children" })
  tree() {
    return this.categories.tree();
  }

  @Post()
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.BUSINESS_UPDATE)
  @ApiOperation({ summary: "Admin: create a category" })
  @ApiResponse({ status: 201, description: "Category created" })
  create(@CurrentUser() admin: Principal, @Body() dto: CreateCategoryDto, @ClientInfo() c: ClientInfoValue) {
    return this.categories.create(admin, dto, c.ipAddress);
  }

  @Patch(":id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.BUSINESS_UPDATE)
  @ApiOperation({ summary: "Admin: rename, move or reorder a category" })
  @ApiResponse({ status: 200, description: "Category updated" })
  update(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto, @ClientInfo() c: ClientInfoValue) {
    return this.categories.update(admin, id, dto, c.ipAddress);
  }
}
