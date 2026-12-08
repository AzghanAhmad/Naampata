import { Global, Module } from "@nestjs/common";
import { AuditController } from "./audit.controller";
import { AuditService } from "./audit.service";
import { OpenLogService } from "./open-log.service";

@Global()
@Module({ controllers: [AuditController], providers: [AuditService, OpenLogService], exports: [AuditService, OpenLogService] })
export class AuditModule {}
