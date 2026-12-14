import { Injectable } from "@nestjs/common";
import { EmailMessage, EmailProvider } from "../email.provider";
import { DEFAULT_REPLY_TO, postJson } from "./http-email";

/** Resend over HTTPS. The sending domain must be verified in Resend (without one it only delivers to your own address). */
@Injectable()
export class ResendProvider extends EmailProvider {
  readonly name = "resend";
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly replyTo: string = DEFAULT_REPLY_TO,
  ) {
    super();
  }

  async send(message: EmailMessage): Promise<void> {
    await postJson(
      "https://api.resend.com/emails",
      { Authorization: `Bearer ${this.apiKey}` },
      { from: this.from, reply_to: this.replyTo, to: [message.to], subject: message.subject, text: message.text, ...(message.html ? { html: message.html } : {}) },
      this.name,
    );
  }
}
