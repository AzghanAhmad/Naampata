import { Module } from "@nestjs/common";
import { BusinessesModule } from "../businesses/businesses.module";
import { CatalogModule } from "../catalog/catalog.module";
import { ContentFilterService } from "../reviews/content-filter.service";
import { ListingsController } from "./listings.controller";
import { ListingLifecycleService } from "./listing-lifecycle.service";
import { ListingsService } from "./listings.service";

@Module({
  imports: [BusinessesModule, CatalogModule],
  controllers: [ListingsController],
  providers: [ListingsService, ListingLifecycleService, ContentFilterService],
  exports: [ListingsService, ListingLifecycleService],
})
export class ListingsModule {}
