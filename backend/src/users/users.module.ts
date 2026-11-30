import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { UsersController } from "./users.controller";
import { UsersExportController } from "./users-export.controller";
import { UsersExportService } from "./users-export.service";
import { UsersService } from "./users.service";

@Module({ imports: [AuthModule], controllers: [UsersController, UsersExportController], providers: [UsersService, UsersExportService], exports: [UsersService] })
export class UsersModule {}
