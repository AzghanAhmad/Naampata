import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration";
import { LocalDiskStorage } from "./local-disk.storage";
import { FILE_STORAGE } from "./storage";
import { UploadsController } from "./uploads.controller";

@Module({
  controllers: [UploadsController],
  providers: [
    {
      provide: FILE_STORAGE,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const u = config.get("uploads", { infer: true });
        return new LocalDiskStorage(u.dir, u.publicBase);
      },
    },
  ],
  exports: [FILE_STORAGE],
})
export class UploadsModule {}
