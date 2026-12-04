import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration";
import { BusinessesModule } from "../businesses/businesses.module";
import { ResponseMetricsModule } from "../chats/response-metrics.module";
import { IntegrationsModule } from "../integrations/integrations.module";
import { GoogleSearchProvider } from "../integrations/google/google-search.provider";
import { OpenSearchSearchProvider } from "../integrations/opensearch/opensearch-search.provider";
import { DatabaseSearchProvider } from "./providers/database-search.provider";
import { selectSearchProvider } from "./search-provider.factory";
import { SearchController } from "./search.controller";
import { SearchProvider } from "./search.provider";
import { SearchService } from "./search.service";

@Module({
  imports: [BusinessesModule, IntegrationsModule, ResponseMetricsModule],
  controllers: [SearchController],
  providers: [
    DatabaseSearchProvider,
    {
      provide: SearchProvider,
      inject: [ConfigService, DatabaseSearchProvider, GoogleSearchProvider, OpenSearchSearchProvider],
      useFactory: (config: ConfigService<AppConfig, true>, database: DatabaseSearchProvider, google: GoogleSearchProvider, opensearch: OpenSearchSearchProvider) =>
        selectSearchProvider(config.get("search", { infer: true }).provider, { database, google, opensearch }),
    },
    SearchService,
  ],
  exports: [SearchService],
})
export class SearchModule {}
