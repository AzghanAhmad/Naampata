export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Swap the provider by binding another class to this token; business code only ever talks to EmailService. */
export abstract class EmailProvider {
  abstract readonly name: string;
  abstract send(message: EmailMessage): Promise<void>;
}
