import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Permissions, Roles } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { CatalogDocsService } from "./catalog-docs.service";
import { CatalogListsService } from "./catalog-lists.service";
import { DOC_ID, EmergencyDto, ListEntryDto, PublishLegalDto, ReasonsDto, RemoveEntryDto, TemplateDto } from "./dto/catalog.dto";

const checkId = (id: string) => {
  if (!DOC_ID.test(id)) throw new BadRequestException("Invalid id.");
  return id;
};

@ApiTags("Admin catalogue")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("admin/catalog")
export class CatalogController {
  constructor(
    private readonly lists: CatalogListsService,
    private readonly docs: CatalogDocsService,
  ) {}

  /* ---- editable lists ---- */

  @Get("lists")
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "Every editable list with its entries (banned words, domains, categories, languages ...)" })
  @ApiOkResponse({ description: "Array of { id, name, description, specRef, canAdd, canRemove, canRename, entries[] }" })
  allLists() {
    return this.lists.all();
  }

  @Get("lists/:id")
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "One list with its entries" })
  @ApiResponse({ status: 404, description: "No such list" })
  oneList(@Param("id") id: string) {
    return this.lists.one(id);
  }

  @Post("lists/:id/entries")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Add an entry (logged)" })
  @ApiResponse({ status: 400, description: "Empty, too long, wrong format, or this list does not allow adding" })
  @ApiResponse({ status: 409, description: "Already on the list" })
  addEntry(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: ListEntryDto, @ClientInfo() client: ClientInfoValue) {
    return this.lists.add(me, id, dto.value, dto.reason, client);
  }

  @Patch("lists/:id/entries/:entryId")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Rename an entry of a category list (logged)" })
  @ApiResponse({ status: 409, description: "The new name is already on the list" })
  renameEntry(@CurrentUser() me: Principal, @Param("id") id: string, @Param("entryId") entryId: string, @Body() dto: ListEntryDto, @ClientInfo() client: ClientInfoValue) {
    return this.lists.rename(me, id, entryId, dto.value, dto.reason, client);
  }

  @Delete("lists/:id/entries/:entryId")
  @HttpCode(200)
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Remove an entry (logged). A category still used by listings is hidden instead" })
  @ApiResponse({ status: 409, description: "A business category that businesses use cannot be removed" })
  removeEntry(@CurrentUser() me: Principal, @Param("id") id: string, @Param("entryId") entryId: string, @Body() dto: RemoveEntryDto, @ClientInfo() client: ClientInfoValue) {
    return this.lists.remove(me, id, entryId, dto.reason, client);
  }

  /* ---- reason lists ---- */

  @Get("reason-lists")
  @ApiOperation({ summary: "Reason lists an admin has changed (every admin pickers read this)" })
  reasonLists() {
    return this.docs.reasonLists();
  }

  @Put("reason-lists/:id")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Replace one reason list (at least one reason)" })
  setReasons(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: ReasonsDto, @ClientInfo() client: ClientInfoValue) {
    return this.docs.setReasons(me, checkId(id), dto.reasons, client);
  }

  /* ---- templates ---- */

  @Get("templates")
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "Message templates an admin has edited" })
  templates() {
    return this.docs.templates();
  }

  @Put("templates/:id")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Save a template subject and text" })
  setTemplate(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: TemplateDto, @ClientInfo() client: ClientInfoValue) {
    return this.docs.setTemplate(me, checkId(id), dto.subject, dto.body, client);
  }

  /* ---- legal pages ---- */

  @Get("legal-pages")
  @Permissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: "Published legal pages with their version history" })
  legalPages() {
    return this.docs.legalPages();
  }

  @Post("legal-pages/:id/publish")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Publish the next version of a legal page, marked material or small" })
  @ApiResponse({ status: 400, description: "Empty text, or the page is reserved" })
  publishLegal(@CurrentUser() me: Principal, @Param("id") id: string, @Body() dto: PublishLegalDto, @ClientInfo() client: ClientInfoValue) {
    return this.docs.publishLegal(me, checkId(id), dto.change, dto.body, dto.reason, client);
  }

  /* ---- emergency switches ---- */

  @Get("emergency")
  @ApiOperation({ summary: "State of the emergency switches (chat, new admin logins, marketing email)" })
  emergency() {
    return this.docs.emergency();
  }

  @Put("emergency/:which")
  @Roles("SUPER_ADMIN")
  @Permissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: "Pause or restart one emergency switch (logged)" })
  @ApiResponse({ status: 400, description: "Unknown switch" })
  setEmergency(@CurrentUser() me: Principal, @Param("which") which: string, @Body() dto: EmergencyDto, @ClientInfo() client: ClientInfoValue) {
    return this.docs.setEmergency(me, which, dto.paused, dto.reason, client);
  }
}
