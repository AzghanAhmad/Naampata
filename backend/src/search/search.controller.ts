import { Controller, Get, Headers, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser, OptionalAuth } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { SearchService } from "./search.service";
import { SearchQueryDto, SuggestQueryDto } from "./dto/search-query.dto";

@ApiTags("Search")
@ApiBearerAuth()
@Controller("search")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  @OptionalAuth()
  @ApiOperation({ summary: "Search businesses: text, category, place, radius, price, open now, five sorts" })
  @ApiResponse({ status: 200, description: "Paginated results; each carries its Nearby or Also available group" })
  @ApiResponse({ status: 502, description: "The search engine is unavailable" })
  find(@Query() query: SearchQueryDto, @CurrentUser() user?: Principal, @Headers("x-viewer-key") viewerKey?: string) {
    return this.search.search(query, user, viewerKey);
  }

  @Get("suggest")
  @OptionalAuth()
  @ApiOperation({ summary: "Type-ahead suggestions (at least 2 characters)" })
  @ApiResponse({ status: 200, description: "Up to 8 suggestions" })
  suggest(@Query() query: SuggestQueryDto) {
    return this.search.suggest(query);
  }
}
