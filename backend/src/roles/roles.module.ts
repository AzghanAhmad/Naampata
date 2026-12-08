import { Module } from "@nestjs/common";
import { RolesController } from "./roles.controller";
import { RolesBootstrapService } from "./roles-bootstrap.service";
import { RolesService } from "./roles.service";

@Module({ controllers: [RolesController], providers: [RolesService, RolesBootstrapService], exports: [RolesService] })
export class RolesModule {}
