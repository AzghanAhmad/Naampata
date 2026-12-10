import type { EmailMessage } from "./email.provider";

/** Fixed templates for the flows the specifications define. They never ask for a password or a one-time code (Changes note L30). */
type Template = Omit<EmailMessage, "to">;

export const emailTemplates = {
  verifyEmail: (link: string): Template => ({
    subject: "Confirm your NAAMPATA email",
    text: `Welcome to NAAMPATA.\n\nConfirm your email address:\n${link}\n\nIf you did not create an account, ignore this message.`,
  }),
  /** Sign-up mail: the code to type on the screen, and a link that confirms the address in one click. */
  joinCode: (code: string, minutes: number, link?: string): Template => ({
    subject: "Your NAAMPATA code",
    text: `Your NAAMPATA code is ${code}

It works for ${minutes} minutes. Never share it with anyone.${link ? `

Or confirm your email with one click:
${link}` : ""}

If you did not try to join NAAMPATA, ignore this message.`,
  }),
  /** Password reset code (AL 3.7, AL 4.4). The link is optional: it only opens the reset screen. */
  passwordResetCode: (code: string, minutes: number, link?: string): Template => ({
    subject: "Your NAAMPATA password reset code",
    text: `Your NAAMPATA password reset code is ${code}

It works for ${minutes} minutes. Enter it on the reset screen. Never share it with anyone.${link ? `

Reset password: ${link}` : ""}

If you did not ask for this, ignore this message. Your password stays the same.`,
  }),
  /** Sent to the owner when someone tries to join with an address that already has an account. */
  accountExistsNotice: (link?: string): Template => ({
    subject: "Someone tried to create a NAAMPATA account with your email",
    text: `Someone tried to create an account with your email. If this was you, sign in or reset your password; if not, ignore this.${link ? `

Sign in: ${link}` : ""}`,
  }),
  passwordChanged: (): Template => ({
    subject: "Your NAAMPATA password was changed",
    text: `Your NAAMPATA password was just reset and every device was signed out.

If this was not you, reset your password again straight away and contact support.`,
  }),
  adminInvite: (link: string): Template => ({
    subject: "You have been invited to the NAAMPATA admin panel",
    text: `You have been added as NAAMPATA staff.\n\nSet your password and two-step sign-in here (the link works for 24 hours):\n${link}`,
  }),
  supportReply: (ticketNumber: number, body: string): Template => ({
    subject: `Re: NAAMPATA support ticket #${ticketNumber}`,
    text: `${body}\n\n(Ticket #${ticketNumber})`,
  }),
  supportInbox: (ticketNumber: number, from: string, subject: string, message: string, joined: boolean): Template => ({
    subject: `${joined ? "New message on" : "New"} support ticket #${ticketNumber}: ${subject}`.slice(0, 200),
    text: `${joined ? "A new message was added to" : "A new ticket was opened:"} #${ticketNumber}
From: ${from}

${message}

Reply from the admin panel (Support).`,
  }),
  supportReceived: (ticketNumber: number): Template => ({
    subject: `We got your message (ticket #${ticketNumber})`,
    text: `We got your message.\n\nYour ticket number is ${ticketNumber}.`,
  }),
};
