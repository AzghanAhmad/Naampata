import { z } from "zod";
import { LIMITS } from "@/constants/limits";

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email: z.string().trim().min(1, "Enter your email.").max(LIMITS.email).email("Enter a valid email"),
  topic: z.string().min(1, "Choose a topic."),
  subject: z.string().trim().min(1, "Add a subject.").max(LIMITS.contact.subject),
  message: z.string().trim().min(1, "Write your message.").max(LIMITS.contact.message),
});
export type ContactForm = z.infer<typeof contactSchema>;

export const copyrightSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email: z.string().trim().min(1, "Enter your email.").email("Enter a valid email"),
  link: z.string().trim().url("Paste the full link to the content on NAAMPATA.").refine((v) => /^https:\/\/(www\.)?naampata\.com\//.test(v), "The link must be a NAAMPATA page."),
  whatWasCopied: z.string().trim().min(1, "Tell us what was copied and why.").max(LIMITS.copyright.what),
  goodFaith: z.boolean().refine((v) => v, "Tick the box to continue."),
});
export type CopyrightForm = z.infer<typeof copyrightSchema>;
