import { Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Public } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { UsersExportService } from "./users-export.service";

function sendFile(res: Response, data: unknown) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="naampata-my-data.json"');
  res.setHeader("Cache-Control", "no-store");
  res.send(JSON.stringify(data, null, 2));
}

@ApiTags("Users")
@Controller("users")
export class UsersExportController {
  constructor(private readonly exports: UsersExportService) {}

  @Get("me/export")
  @Audience("USER")
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: "Download all my data as a JSON file." })
  async download(@CurrentUser() principal: Principal, @Res() res: Response) {
    sendFile(res, await this.exports.build(principal.id));
  }

  @Post("me/export/email")
  @Audience("USER")
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Email me a 24-hour link to download my data. One per 7 days." })
  emailLink(@CurrentUser() principal: Principal, @ClientInfo() client: ClientInfoValue, @Req() req: Request) {
    // Used only when PUBLIC_API_URL is not configured: the address the caller reached us on (https behind the proxy).
    const origin = `${req.protocol}://${req.get("host")}`;
    return this.exports.emailLink(principal.id, client, origin);
  }

  @Get("export/download")
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: "Download my data from the emailed link." })
  async fromLink(@Query("token") token: string, @Res() res: Response) {
    sendFile(res, await this.exports.build(this.exports.verifyLink(token)));
  }
}
