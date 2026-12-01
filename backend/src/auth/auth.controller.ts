import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Public } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { AuthService } from "./auth.service";
import { AppleLoginDto, ChangePasswordDto, ForgotPasswordDto, GoogleLoginDto, LoginDto, LoginResponseDto, LogoutDto, MessageDto, RefreshDto, RegisterDto, ResendVerificationDto, ResetPasswordDto, TokenPairDto, VerifyEmailDto } from "./dto/auth.dto";

const strict = { default: { limit: 5, ttl: 60_000 } };

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(strict)
  @Post("register")
  @ApiOperation({ summary: "Join with email and password. The account stays Unverified until the email link is used." })
  @ApiResponse({ status: 201, description: "Account created; verification email sent." })
  @ApiResponse({ status: 409, description: "Email already in use." })
  register(@Body() dto: RegisterDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.register(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("login")
  @ApiOperation({ summary: "Sign in. Signing in during the 30-day deletion window restores the account." })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  @ApiResponse({ status: 401, description: "Invalid email or password (same answer for unknown email)." })
  @ApiResponse({ status: 403, description: "Account suspended." })
  @ApiResponse({ status: 429, description: "Temporarily locked after repeated failures." })
  login(@Body() dto: LoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.login(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("google")
  @ApiOperation({ summary: "Sign in or join with a Google ID token. The email must be verified by Google." })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  @ApiResponse({ status: 401, description: "Google token not valid." })
  @ApiResponse({ status: 503, description: "Google sign-in is not configured." })
  google(@Body() dto: GoogleLoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.loginWithGoogle(dto.credential, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("apple")
  @ApiOperation({ summary: "Sign in or join with a Sign in with Apple identity token." })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  @ApiResponse({ status: 401, description: "Apple token not valid." })
  @ApiResponse({ status: 503, description: "Apple sign-in is not configured." })
  apple(@Body() dto: AppleLoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.loginWithApple(dto.identityToken, { firstName: dto.firstName, lastName: dto.lastName }, client);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("refresh")
  @ApiOperation({ summary: "Rotate the refresh token. Reusing an old token ends the whole session family." })
  @ApiResponse({ status: 200, type: TokenPairDto })
  @ApiResponse({ status: 401, description: "Session ended." })
  refresh(@Body() dto: RefreshDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.refresh(dto.refreshToken, client);
  }

  @ApiBearerAuth()
  @Audience("USER")
  @HttpCode(HttpStatus.OK)
  @Post("logout")
  @ApiOperation({ summary: "End the current session." })
  @ApiResponse({ status: 200, type: MessageDto })
  logout(@CurrentUser() principal: Principal, @Body() _dto: LogoutDto) {
    return this.auth.logout(principal);
  }

  @ApiBearerAuth()
  @Audience("USER")
  @HttpCode(HttpStatus.OK)
  @Post("logout-all")
  @ApiOperation({ summary: "End every session of this account." })
  @ApiResponse({ status: 200, type: MessageDto })
  logoutAll(@CurrentUser() principal: Principal, @ClientInfo() client: ClientInfoValue) {
    return this.auth.logoutAll(principal, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("forgot-password")
  @ApiOperation({ summary: "Email a reset link. Always answers 200, whether or not the email has an account." })
  @ApiResponse({ status: 200, type: MessageDto })
  forgotPassword(@Body() dto: ForgotPasswordDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.forgotPassword(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("reset-password")
  @ApiOperation({ summary: "Set a new password with a single-use token. Ends all sessions." })
  @ApiResponse({ status: 200, type: MessageDto })
  @ApiResponse({ status: 400, description: "Token invalid, used or expired." })
  resetPassword(@Body() dto: ResetPasswordDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.resetPassword(dto, client);
  }

  @ApiBearerAuth()
  @Audience("USER")
  @HttpCode(HttpStatus.OK)
  @Post("change-password")
  @ApiOperation({ summary: "Change password (current password required). Other sessions end." })
  @ApiResponse({ status: 200, type: MessageDto })
  @ApiResponse({ status: 400, description: "Wrong current password." })
  changePassword(@CurrentUser() principal: Principal, @Body() dto: ChangePasswordDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.changePassword(principal, dto, client);
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post("verify-email")
  @ApiOperation({ summary: "Confirm the email address with the token from the email." })
  @ApiResponse({ status: 200, type: MessageDto })
  @ApiResponse({ status: 400, description: "Token invalid, used or expired." })
  verifyEmail(@Body() dto: VerifyEmailDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.verifyEmail(dto.token, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("resend-verification")
  @ApiOperation({ summary: "Send the verification email again. Always answers 200." })
  @ApiResponse({ status: 200, type: MessageDto })
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.auth.resendVerification(dto);
  }
}
