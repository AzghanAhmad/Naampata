import type { EmailMessage } from "./email.provider";

/** Fixed templates for the flows the specifications define. They never ask for a password or a one-time code (Changes note L30). */
type Template = Omit<EmailMessage, "to">;

export const emailTemplates = {
  verifyEmail: (link: string): Template => ({
    subject: "Confirm your NAAMPATA email",
    text: `Welcome to NAAMPATA.\n\nConfirm your email address:\n${link}\n\nIf you did not create an account, ignore this message.`,
  }),
  passwordReset: (link: string): Template => ({
    subject: "Reset your NAAMPATA password",
    text: `We received a request to reset your password.\n\nChoose a new one here:\n${link}\n\nIf you did not ask for this, ignore this message. Your password stays the same.`,
  }),
  adminInvite: (link: string): Template => ({
    subject: "You have been invited to the NAAMPATA admin panel",
    text: `You have been added as NAAMPATA staff.\n\nSet your password and two-step sign-in here (the link works for 24 hours):\n${link}`,
  }),
  supportReply: (ticketNumber: number, body: string): Template => ({
    subject: `Re: NAAMPATA support ticket #${ticketNumber}`,
    text: `${body}\n\n(Ticket #${ticketNumber})`,
  }),
  supportReceived: (ticketNumber: number): Template => ({
    subject: `We got your message (ticket #${ticketNumber})`,
    text: `We got your message.\n\nYour ticket number is ${ticketNumber}.`,
  }),
};
