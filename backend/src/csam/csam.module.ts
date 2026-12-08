import { Module } from "@nestjs/common";
import { CsamController } from "./csam.controller";
import { CsamService } from "./csam.service";

@Module({ controllers: [CsamController], providers: [CsamService], exports: [CsamService] })
export class CsamModule {}
