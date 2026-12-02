import { Global, Module } from "@nestjs/common";
import { CatalogController } from "./catalog.controller";
import { CatalogDocsService } from "./catalog-docs.service";
import { CatalogListsService } from "./catalog-lists.service";

@Global()
@Module({ controllers: [CatalogController], providers: [CatalogListsService, CatalogDocsService], exports: [CatalogListsService, CatalogDocsService] })
export class CatalogModule {}
