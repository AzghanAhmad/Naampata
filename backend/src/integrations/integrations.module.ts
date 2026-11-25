import { Module } from "@nestjs/common";
import { GoogleSearchProvider } from "./google/google-search.provider";
import { GoogleSearchService } from "./google/google-search.service";
import { OpenSearchSearchProvider } from "./opensearch/opensearch-search.provider";

/** Outside-world adapters. ConfigService is global; only the search module consumes these. */
@Module({
  providers: [GoogleSearchService, GoogleSearchProvider, OpenSearchSearchProvider],
  exports: [GoogleSearchProvider, OpenSearchSearchProvider],
})
export class IntegrationsModule {}
