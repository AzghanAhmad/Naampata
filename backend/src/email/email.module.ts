import { Global, Logger, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration";
import { EmailProvider } from "./email.provider";
import { EmailService } from "./email.service";
import { BrevoProvider } from "./providers/brevo.provider";
import { ConsoleProvider } from "./providers/console.provider";
import { ResendProvider } from "./providers/resend.provider";
import { SmtpProvider } from "./providers/smtp.provider";

/**
 * EMAIL_PROVIDER picks the sender: brevo | resend (HTTPS APIs, work on hosts that block SMTP) | smtp | console.
 * Left empty it is chosen from what is configured: an API key needs EMAIL_PROVIDER too, otherwise SMTP when a host
 * is set, otherwise the console (emails are written to the log).
 */
export function selectEmailProvider(config: ConfigService<AppConfig, true>): EmailProvider {
  const email = config.get("email", { infer: true });
  const kind = email.provider || (email.host ? "smtp" : "console");
  if ((kind === "brevo" || kind === "resend") && !email.apiKey) throw new Error(`EMAIL_PROVIDER=${kind} needs EMAIL_API_KEY`);
  switch (kind) {
    case "brevo":
      return new BrevoProvider(email.apiKey, email.from);
    case "resend":
      return new ResendProvider(email.apiKey, email.from);
    case "smtp":
      return new SmtpProvider(config);
    default:
      return new ConsoleProvider();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: EmailProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const provider = selectEmailProvider(config);
        new Logger("Email").log(`Email provider: ${provider.name}${provider.name === "console" ? " (emails are only written to the log)" : ""}`);
        return provider;
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
