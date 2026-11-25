import { Injectable, Logger } from "@nestjs/common";
import { EmailMessage, EmailProvider } from "../email.provider";

/** Development fallback: writes the email to the log instead of sending it. */
@Injectable()
export class ConsoleProvider extends EmailProvider {
  readonly name = "console";
  private readonly logger = new Logger("Email");

  async send(message: EmailMessage): Promise<void> {
    this.logger.log(`To: ${message.to} | ${message.subject}\n${message.text}`);
  }
}
