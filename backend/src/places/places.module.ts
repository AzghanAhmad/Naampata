import { Module } from "@nestjs/common";
import { PinMapController } from "./pin-map.controller";
import { PinMapService } from "./pin-map.service";
import { PlacesController } from "./places.controller";
import { PlacesService } from "./places.service";

@Module({ controllers: [PlacesController, PinMapController], providers: [PlacesService, PinMapService], exports: [PlacesService] })
export class PlacesModule {}
