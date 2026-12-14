import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsNotEmpty, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from "class-validator";
import { ADMIN_PASSWORD_MIN, PASSWORD_MAX } from "../auth.constants";
import { RefreshDto } from "./auth.dto";

const lower = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toLowerCase() : value);

export class AdminLoginDto {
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

export class AdminTwoFactorLoginDto {
  @ApiProperty({ description: "challengeToken from the password step (valid 5 minutes)." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  challengeToken: string;

  @ApiProperty({ example: "123456", description: "Six-digit code from the authenticator app." })
  @IsString()
  @Matches(/^\d{6}$/, { message: "code must be 6 digits" })
  code: string;
}

export class AdminRecoveryLoginDto extends AdminLoginDto {
  @ApiProperty({ description: "The one-time recovery code shown when 2FA was first set up." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  recoveryCode: string;
}

export class AdminInviteAcceptDto {
  @ApiProperty({ description: "Token from the invite email (valid 24 hours)." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token: string;

  @ApiProperty({ minLength: ADMIN_PASSWORD_MIN, maxLength: PASSWORD_MAX })
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  password: string;
}

export class AdminPasswordResetDto {
  @ApiProperty({ description: "setupToken from the login step (valid 15 minutes)." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  setupToken: string;

  @ApiProperty({ minLength: ADMIN_PASSWORD_MIN })
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  newPassword: string;
}

export class AdminTwoFactorSetupDto {
  @ApiProperty({ description: "setupToken from the login, recovery or invite step (valid 15 minutes)." })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  setupToken: string;

  @ApiPropertyOptional({ minLength: ADMIN_PASSWORD_MIN, description: "Required when the account must choose a new password first (temporary password)." })
  @IsOptional()
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  newPassword?: string;
}

export class AdminTwoFactorConfirmDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  setupToken: string;

  @ApiProperty({ example: "123456" })
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: "code must be 6 digits" })
  code: string;
}

export class AdminRefreshDto extends RefreshDto {}

export class AdminProfileDto {
  @ApiProperty() id: string;
  @ApiProperty() email: string;
  @ApiProperty() name: string;
  @ApiProperty() status: string;
  @ApiProperty() twoFactorEnabled: boolean;
  @ApiProperty({ nullable: true, type: String, format: "date-time" }) lastLoginAt: Date | null;
  @ApiProperty({ type: [String] }) roles: string[];
  @ApiProperty({ type: [String] }) permissions: string[];
}

export class AdminSessionResponseDto {
  @ApiProperty() accessToken: string;
  @ApiProperty() refreshToken: string;
  @ApiProperty() expiresIn: number;
  @ApiProperty({ type: AdminProfileDto }) admin: AdminProfileDto;
  @ApiPropertyOptional({ description: "Shown once, only when a new recovery code was created." }) recoveryCode?: string;
}

export class AdminChallengeResponseDto {
  @ApiPropertyOptional() twoFactorRequired?: boolean;
  @ApiPropertyOptional({ description: "Short-lived token to send with the 6-digit code to /auth/admin/login/2fa." }) challengeToken?: string;
  @ApiPropertyOptional() setupRequired?: boolean;
  @ApiPropertyOptional({ description: "Token for /auth/admin/2fa/setup and /confirm." }) setupToken?: string;
  @ApiPropertyOptional() mustResetPassword?: boolean;
  @ApiPropertyOptional({ description: "Without 2FA: the account must choose a new password at /auth/admin/password/reset." }) passwordResetRequired?: boolean;
  @ApiPropertyOptional({ description: "Shown once after a recovery login." }) recoveryCode?: string;
}

export class AdminTwoFactorSetupResponseDto {
  @ApiProperty() setupToken: string;
  @ApiProperty({ description: "otpauth:// URL for the authenticator app QR code." }) otpauthUrl: string;
  @ApiProperty({ description: "Manual entry key; shown once." }) secret: string;
}
