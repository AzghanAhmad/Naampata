import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import type { AppConfig } from "../config/configuration";
import { durationToMs } from "../common/utils/crypto";
import { AdminAuthController } from "./admin-auth.controller";
import { AdminAuthService } from "./admin-auth.service";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { JwtStrategy } from "./jwt.strategy";
import { PasswordService } from "./password.service";
import { PrincipalService } from "./principal.service";
import { SessionService } from "./session.service";

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const jwt = config.get("jwt", { infer: true });
        return { secret: jwt.accessSecret, signOptions: { expiresIn: Math.floor(durationToMs(jwt.accessExpiresIn) / 1000) } };
      },
    }),
  ],
  controllers: [AuthController, AdminAuthController],
  providers: [AuthService, AdminAuthService, PasswordService, PrincipalService, SessionService, JwtStrategy],
  exports: [PasswordService, SessionService, PrincipalService, AuthService],
})
export class AuthModule {}
