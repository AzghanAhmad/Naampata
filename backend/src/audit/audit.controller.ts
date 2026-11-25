import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Audience, Permissions } from "../common/decorators";
import { PERMISSIONS } from "../common/constants/permissions";
import { AuditService } from "./audit.service";
import { AuditQueryDto } from "./dto/audit-query.dto";

@ApiTags("Audit")
@ApiBearerAuth()
@Audience("ADMIN")
@Controller("audit-logs")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @Permissions(PERMISSIONS.AUDIT_READ)
  @ApiOperation({ summary: "Read the audit log (read-only; rows can never be edited or deleted)" })
  @ApiOkResponse({ description: "Paginated audit rows, newest first" })
  list(@Query() query: AuditQueryDto) {
    return this.audit.list(query);
  }
}
