import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration";
import { EmailProvider } from "./email.provider";
import { EmailService } from "./email.service";
import { ConsoleProvider } from "./providers/console.provider";
import { SmtpProvider } from "./providers/smtp.provider";

@Global()
@Module({
  providers: [
    {
      provide: EmailProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => (config.get("email", { infer: true }).host ? new SmtpProvider(config) : new ConsoleProvider()),
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
