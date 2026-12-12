import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { Audience, ClientInfo, ClientInfoValue, CurrentUser, Public } from "../common/decorators";
import type { Principal } from "../common/interfaces/principal";
import { AuthService } from "./auth.service";
import { AppleLoginDto, ChangePasswordDto, ForgotPasswordDto, GoogleLoginDto, LoginDto, LoginResponseDto, LogoutDto, MessageDto, CodeChallengeDto, RefreshDto, RegisterDto, ResendCodeDto, ResendVerificationDto, ResetPasswordDto, ResetTicketDto, TokenPairDto, VerifyCodeDto, VerifyEmailDto } from "./dto/auth.dto";

const strict = { default: { limit: 5, ttl: 60_000 } };

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(strict)
  @Post("register")
  @ApiOperation({ summary: "Join with email and password. Answers with a code-screen challenge; the account stays Unverified until the emailed 6-digit code is entered. An email that is already registered gets the same answer (and the owner a notice)." })
  @ApiResponse({ status: 201, type: CodeChallengeDto })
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
    return this.auth.loginWithGoogle(dto.credential, client, dto.regionHint);
  }

  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("google/link")
  @ApiOperation({ summary: "Add Google as a sign-in method for the signed-in account (same verified email)." })
  @ApiResponse({ status: 200, type: MessageDto })
  @ApiResponse({ status: 409, description: "The Google account uses a different email." })
  linkGoogle(@CurrentUser() principal: Principal, @Body() dto: GoogleLoginDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.linkGoogle(principal.id, dto.credential, client);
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
    return this.auth.loginWithApple(dto.identityToken, { firstName: dto.firstName, lastName: dto.lastName }, client, dto.regionHint);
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
  @ApiOperation({ summary: "Email a 6-digit reset code. Always answers 200 with a code-screen challenge, whether or not the email has an account." })
  @ApiResponse({ status: 200, type: CodeChallengeDto })
  forgotPassword(@Body() dto: ForgotPasswordDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.forgotPassword(dto, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("verify-reset-code")
  @ApiOperation({ summary: "Check the reset code (10 minutes, 5 tries). Returns a short-lived ticket for reset-password." })
  @ApiResponse({ status: 200, type: ResetTicketDto })
  verifyResetCode(@Body() dto: VerifyCodeDto) {
    return this.auth.verifyResetCode(dto.challengeId, dto.code);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("verify-code")
  @ApiOperation({ summary: "Join: the emailed code verifies the address and signs the person in." })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  verifyCode(@Body() dto: VerifyCodeDto, @ClientInfo() client: ClientInfoValue) {
    return this.auth.verifyCode(dto.challengeId, dto.code, client);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("resend-code")
  @ApiOperation({ summary: "Send a new code for a code screen (60 s apart, 5 per hour, 10 per day). Same answer for any challenge id." })
  @ApiResponse({ status: 200, type: CodeChallengeDto })
  resendCode(@Body() dto: ResendCodeDto) {
    return this.auth.resendCode(dto.challengeId);
  }

  @Public()
  @Throttle(strict)
  @HttpCode(HttpStatus.OK)
  @Post("reset-password")
  @ApiOperation({ summary: "Set a new password with the ticket from verify-reset-code. Ends all sessions and emails a confirmation." })
  @ApiResponse({ status: 200, type: MessageDto })
  @ApiResponse({ status: 410, description: "Ticket expired or used." })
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
