import { Body, Controller, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Public } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { AdminAuthService } from "./admin-auth.service";
import {
  AdminChallengeResponseDto,
  AdminInviteAcceptDto,
  AdminLoginDto,
  AdminPasswordResetDto,
  AdminProfileDto,
  AdminRecoveryLoginDto,
  AdminRefreshDto,
  AdminSessionResponseDto,
  AdminTwoFactorConfirmDto,
  AdminTwoFactorLoginDto,
  AdminTwoFactorSetupDto,
  AdminTwoFactorSetupResponseDto,
} from "./dto/admin-auth.dto";
import { MessageDto, TokenPairDto } from "./dto/auth.dto";

const strict = { default: { limit: 10, ttl: 60_000 } };

@ApiTags("Admin auth")
@Controller("auth/admin")
export class AdminAuthController {
  constructor(private readonly admin: AdminAuthService) {}

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("login")
  @ApiOperation({ summary: "Step 1: email and password. Returns a 2FA challenge, or a setup-required response when no second factor exists yet." })
  @ApiResponse({ status: 200, type: AdminChallengeResponseDto })
  @ApiResponse({ status: 401, description: "Invalid email or password." })
  @ApiResponse({ status: 423, description: "Account locked after repeated failures." })
  login(@Body() dto: AdminLoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.login(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("password/reset")
  @ApiOperation({ summary: "Two-step sign-in off: replace a temporary password, then sign in." })
  @ApiResponse({ status: 200, type: AdminSessionResponseDto })
  resetPassword(@Body() dto: AdminPasswordResetDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.resetPassword(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("login/2fa")
  @ApiOperation({ summary: "Step 2: the challenge token and the 6-digit authenticator code." })
  @ApiResponse({ status: 200, type: AdminSessionResponseDto })
  @ApiResponse({ status: 401, description: "Wrong code or expired challenge." })
  @ApiResponse({ status: 423, description: "Account locked." })
  loginWithCode(@Body() dto: AdminTwoFactorLoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.loginWithCode(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("recovery-login")
  @ApiOperation({ summary: "First-created Super Admin only: password plus one-time recovery code. Resets 2FA and returns a new recovery code once." })
  @ApiResponse({ status: 200, type: AdminChallengeResponseDto })
  @ApiResponse({ status: 401, description: "Invalid credentials or recovery code." })
  recoveryLogin(@Body() dto: AdminRecoveryLoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.recoveryLogin(dto, client);
  }

  @Public()
  @Throttle(strict)
  @Post("invite/accept")
  @ApiOperation({ summary: "Accept an invite (24 h link): set a password of at least 12 characters and start 2FA setup." })
  @ApiResponse({ status: 201, type: AdminTwoFactorSetupResponseDto })
  @ApiResponse({ status: 400, description: "Invite invalid, used or expired." })
  acceptInvite(@Body() dto: AdminInviteAcceptDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.acceptInvite(dto, client);
  }

  @Public()
  @Throttle(strict)
  @Post("2fa/setup")
  @ApiOperation({ summary: "Start 2FA setup: returns the otpauth URL and secret once." })
  @ApiResponse({ status: 201, type: AdminTwoFactorSetupResponseDto })
  setupTwoFactor(@Body() dto: AdminTwoFactorSetupDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.setupTwoFactor(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("2fa/confirm")
  @ApiOperation({ summary: "Confirm 2FA with the first code. Signs the admin in; returns a recovery code once for the first Super Admin." })
  @ApiResponse({ status: 200, type: AdminSessionResponseDto })
  confirmTwoFactor(@Body() dto: AdminTwoFactorConfirmDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.confirmTwoFactor(dto, client);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("refresh")
  @ApiOperation({ summary: "Rotate the refresh token. Admin sessions end 12 hours after sign-in or after 30 idle minutes." })
  @ApiResponse({ status: 200, type: TokenPairDto })
  refresh(@Body() dto: AdminRefreshDto, @ClientInfo() client: ClientInfoValue) {
    return this.admin.refresh(dto.refreshToken, client);
  }

  @ApiBearerAuth()
  @Audience("ADMIN")
  @HttpCode(HttpStatus.OK)
  @Post("logout")
  @ApiOperation({ summary: "End the current admin session." })
  @ApiResponse({ status: 200, type: MessageDto })
  logout(@CurrentUser() principal: Principal, @ClientInfo() client: ClientInfoValue) {
    return this.admin.logout(principal, client);
  }

  @ApiBearerAuth()
  @Audience("ADMIN")
  @Get("me")
  @ApiOperation({ summary: "The signed-in admin with roles and permissions." })
  @ApiResponse({ status: 200, type: AdminProfileDto })
  me(@CurrentUser() principal: Principal) {
    return this.admin.me(principal);
  }
}
