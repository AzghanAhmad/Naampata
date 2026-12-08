import { Module } from "@nestjs/common";
import { AdminStorePricesController, PlanPricesController } from "./store-prices.controller";
import { StorePricesService } from "./store-prices.service";

@Module({ controllers: [PlanPricesController, AdminStorePricesController], providers: [StorePricesService] })
export class StorePricesModule {}
