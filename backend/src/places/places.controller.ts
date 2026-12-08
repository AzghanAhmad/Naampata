import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, OptionalAuth, Permissions, Public } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import type { Principal } from "../common/interfaces/principal";
import { PlacesService } from "./places.service";
import { NearestCityQueryDto, CreateAreaDto, CreateCityDto, CreateCountryDto, CreateRegionDto, PlacesQueryDto, UpdateAreaDto, UpdateCityDto, UpdateCountryDto, UpdateRegionDto } from "./dto/places.dto";

@ApiTags("Places")
@ApiBearerAuth()
@Controller("places")
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  // ---- public --------------------------------------------------------------------------------------------------

  @Get("countries")
  @Public()
  @ApiOperation({ summary: "All countries" })
  @ApiResponse({ status: 200, description: "Countries" })
  countries() {
    return this.places.countries();
  }

  @Get("countries/:code/regions")
  @Public()
  @ApiOperation({ summary: "Regions of a country" })
  @ApiResponse({ status: 200, description: "Regions" })
  regions(@Param("code") code: string, @Query("q") q?: string) {
    return this.places.regions(code, q);
  }

  @Get("countries/:code/cities")
  @Public()
  @ApiOperation({ summary: "Cities of a country, searchable by name and region" })
  @ApiResponse({ status: 200, description: "Paginated cities" })
  cities(@Param("code") code: string, @Query() query: PlacesQueryDto) {
    return this.places.cities(code, query);
  }

  @Get("nearest")
  @Public()
  @ApiOperation({ summary: "The stored city closest to a point (used by \"Use my current location\"; the point is not stored)" })
  @ApiResponse({ status: 200, description: "The nearest city, or null when none is within range" })
  nearest(@Query() query: NearestCityQueryDto) {
    return this.places.nearestCity(query.lat, query.lng);
  }

  @Get("cities/:id")
  @OptionalAuth()
  @ApiOperation({ summary: "One city (hidden cities are visible to place managers only)" })
  @ApiResponse({ status: 200, description: "City" })
  city(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user?: Principal) {
    return this.places.city(id, user);
  }

  @Get("cities/:id/areas")
  @Public()
  @ApiOperation({ summary: "Areas of a city, searchable by name" })
  @ApiResponse({ status: 200, description: "Paginated areas" })
  areas(@Param("id", ParseUUIDPipe) id: string, @Query() query: PlacesQueryDto) {
    return this.places.areas(id, query);
  }

  // ---- admin ---------------------------------------------------------------------------------------------------

  @Post("countries")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: add a country" })
  @ApiResponse({ status: 201, description: "Country created" })
  createCountry(@CurrentUser() admin: Principal, @Body() dto: CreateCountryDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.createCountry(admin, dto, c.ipAddress);
  }

  @Patch("countries/:code")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: rename a country (returns affected listing count)" })
  @ApiResponse({ status: 200, description: "Country updated" })
  updateCountry(@CurrentUser() admin: Principal, @Param("code") code: string, @Body() dto: UpdateCountryDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.updateCountry(admin, code, dto, c.ipAddress);
  }

  @Post("regions")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: add a region" })
  @ApiResponse({ status: 201, description: "Region created" })
  createRegion(@CurrentUser() admin: Principal, @Body() dto: CreateRegionDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.createRegion(admin, dto, c.ipAddress);
  }

  @Patch("regions/:id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: rename a region (returns affected listing count)" })
  @ApiResponse({ status: 200, description: "Region updated" })
  updateRegion(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateRegionDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.updateRegion(admin, id, dto, c.ipAddress);
  }

  @Post("cities")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: add a city" })
  @ApiResponse({ status: 201, description: "City created" })
  createCity(@CurrentUser() admin: Principal, @Body() dto: CreateCityDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.createCity(admin, dto, c.ipAddress);
  }

  @Patch("cities/:id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: edit a city (name, region, radius, manual flag; hidden is Super Admin only)" })
  @ApiResponse({ status: 200, description: "City updated, with the number of affected listings" })
  updateCity(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateCityDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.updateCity(admin, id, dto, c.ipAddress);
  }

  @Post("areas")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: add an area to a city" })
  @ApiResponse({ status: 201, description: "Area created" })
  createArea(@CurrentUser() admin: Principal, @Body() dto: CreateAreaDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.createArea(admin, dto, c.ipAddress);
  }

  @Patch("areas/:id")
  @Audience("ADMIN")
  @Permissions(PERMISSIONS.PLACES_MANAGE)
  @ApiOperation({ summary: "Admin: rename or hide an area (returns affected listing count)" })
  @ApiResponse({ status: 200, description: "Area updated" })
  updateArea(@CurrentUser() admin: Principal, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateAreaDto, @ClientInfo() c: ClientInfoValue) {
    return this.places.updateArea(admin, id, dto, c.ipAddress);
  }
}
