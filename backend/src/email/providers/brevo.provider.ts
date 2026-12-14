import { Injectable } from "@nestjs/common";
import { EmailMessage, EmailProvider } from "../email.provider";
import { DEFAULT_REPLY_TO, parseSender, postJson } from "./http-email";

/**
 * Brevo transactional email over HTTPS (free plan: 300 a day). Works where outbound SMTP is blocked (Railway Hobby).
 * The sender address must be verified in Brevo (a single address is enough, no domain needed).
 */
@Injectable()
export class BrevoProvider extends EmailProvider {
  readonly name = "brevo";
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly replyTo: string = DEFAULT_REPLY_TO,
  ) {
    super();
  }

  async send(message: EmailMessage): Promise<void> {
    const sender = parseSender(this.from);
    await postJson(
      "https://api.brevo.com/v3/smtp/email",
      { "api-key": this.apiKey },
      { sender, replyTo: { email: this.replyTo }, to: [{ email: message.to }], subject: message.subject, textContent: message.text, ...(message.html ? { htmlContent: message.html } : {}) },
      this.name,
    );
  }
}
