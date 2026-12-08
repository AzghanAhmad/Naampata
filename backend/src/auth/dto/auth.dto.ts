import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { PASSWORD_MAX, PASSWORD_MIN } from "../auth.constants";

const lower = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toLowerCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class RegisterDto {
  @ApiProperty({ example: "ada@example.com" })
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @IsString()
  @MinLength(PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  password: string;

  @ApiProperty({ example: "Ada" })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  firstName: string;

  @ApiProperty({ example: "Lovelace" })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  lastName: string;

  @ApiProperty({ description: "Marketing email consent, recorded separately from the terms (AL 3.1)." })
  @IsBoolean()
  marketingOptIn: boolean;

  @ApiPropertyOptional({ example: "PK", description: "Region from the device or browser setting (AL 3.1 step 7); the visitor IP is the fallback." })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  regionHint?: string;

  @ApiPropertyOptional({ description: "Affiliate code from the referral link the visitor came in with. Ignored when it is not a real code." })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  referralCode?: string;
}

export class GoogleLoginDto {
  @ApiProperty({ description: "The Google ID token (credential) from Google Identity Services." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  credential: string;

  @ApiPropertyOptional({ example: "PK", description: "Region from the device setting, used only when this creates an account." })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  regionHint?: string;
}

export class AppleLoginDto {
  @ApiProperty({ description: "The Apple identity token (id_token) from Sign in with Apple." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  identityToken: string;

  @ApiProperty({ required: false, description: "Apple sends the name only on the first sign-in." })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  firstName?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  lastName?: string;

  @ApiPropertyOptional({ example: "PK", description: "Region from the device setting, used only when this creates an account." })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  regionHint?: string;
}

export class LoginDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password: string;
}

export class RefreshDto {
  @ApiProperty({ description: "The refresh token from sign-in or the last refresh." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken: string;
}

export class LogoutDto {
  @ApiPropertyOptional({ description: "Ignored when sent with a valid access token; the current session is ended." })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  refreshToken?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: "Reset ticket returned by verify-reset-code." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;

  @ApiProperty({ minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @IsString()
  @MinLength(PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  newPassword: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty({ minLength: PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @IsString()
  @MinLength(PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  newPassword: string;
}

export class VerifyEmailDto {
  @ApiProperty({ description: "Token from the verification email link." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;
}

export class ResendVerificationDto {
  @ApiProperty()
  @Transform(lower)
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class UserSummaryDto {
  @ApiProperty() id: string;
  @ApiProperty() email: string;
  @ApiProperty() firstName: string;
  @ApiProperty() lastName: string;
  @ApiProperty() displayName: string;
  @ApiProperty() status: string;
  @ApiProperty() emailVerified: boolean;
  @ApiProperty({ type: [String] }) roles: string[];
  @ApiProperty({ type: [String] }) permissions: string[];
  @ApiPropertyOptional({ nullable: true }) businessId?: string | null;
}

export class TokenPairDto {
  @ApiProperty() accessToken: string;
  @ApiProperty() refreshToken: string;
  @ApiProperty({ description: "Access token lifetime in seconds." }) expiresIn: number;
}

export class LoginResponseDto extends TokenPairDto {
  @ApiProperty({ type: UserSummaryDto }) user: UserSummaryDto;
  @ApiProperty({ description: "True when the sign-in cancelled a pending account deletion." }) accountRestored: boolean;
}

export class MessageDto {
  @ApiProperty() message: string;
}

export class VerifyCodeDto {
  @ApiProperty({ description: "The challenge id from the screen that sent the code." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  challengeId: string;

  @ApiProperty({ example: "123456" })
  @Transform(trim)
  @Matches(/^[0-9]{6}$/, { message: "code must be 6 digits" })
  code: string;
}

export class ResendCodeDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  challengeId: string;
}

export class CodeChallengeDto {
  @ApiProperty() challengeId: string;
  @ApiProperty({ example: "a•••@gmail.com" }) maskedEmail: string;
  @ApiProperty({ enum: ["SENT", "DELAYED"] }) delivery: "SENT" | "DELAYED";
  @ApiProperty({ description: "Codes sent for this screen in the last hour." }) sends: number;
}

export class ResetTicketDto {
  @ApiProperty() resetToken: string;
}
