import { Injectable, Logger } from "@nestjs/common";
import { EmailMessage, EmailProvider } from "./email.provider";

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly provider: EmailProvider) {}

  /** Sends one email. Returns false (and logs) on failure so a mail outage never breaks the request that triggered it. */
  async send(message: EmailMessage): Promise<boolean> {
    try {
      await this.provider.send(message);
      return true;
    } catch (e) {
      this.logger.error(`Sending "${message.subject}" via ${this.provider.name} failed: ${(e as Error).message}`);
      return false;
    }
  }
}
