import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createTransport, Transporter } from "nodemailer";
import type { AppConfig } from "../../config/configuration";
import { DEFAULT_REPLY_TO } from "./http-email";
import { EmailMessage, EmailProvider } from "../email.provider";

@Injectable()
export class SmtpProvider extends EmailProvider {
  readonly name = "smtp";
  private readonly transport: Transporter;
  private readonly from: string;
  private readonly replyTo: string;

  constructor(config: ConfigService<AppConfig, true>) {
    super();
    const email = config.get("email", { infer: true });
    this.from = email.from;
    this.replyTo = email.replyTo || DEFAULT_REPLY_TO;
    this.transport = createTransport({
      host: email.host,
      port: email.port,
      secure: email.secure,
      auth: email.user ? { user: email.user, pass: email.password } : undefined,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    await this.transport.sendMail({ from: this.from, replyTo: this.replyTo, to: message.to, subject: message.subject, text: message.text, html: message.html });
  }
}
