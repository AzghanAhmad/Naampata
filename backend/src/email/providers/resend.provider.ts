import { Injectable } from "@nestjs/common";
import { EmailMessage, EmailProvider } from "../email.provider";
import { postJson } from "./http-email";

/** Resend over HTTPS. The sending domain must be verified in Resend (without one it only delivers to your own address). */
@Injectable()
export class ResendProvider extends EmailProvider {
  readonly name = "resend";
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {
    super();
  }

  async send(message: EmailMessage): Promise<void> {
    await postJson(
      "https://api.resend.com/emails",
      { Authorization: `Bearer ${this.apiKey}` },
      { from: this.from, to: [message.to], subject: message.subject, text: message.text, ...(message.html ? { html: message.html } : {}) },
      this.name,
    );
  }
}
