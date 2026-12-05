/**
 * Public contact details, in one place. Every value comes from a NEXT_PUBLIC_* variable so the client can
 * correct them without a code change. An empty value hides its row: nothing here is ever invented.
 * Rebuild after changing (Next inlines NEXT_PUBLIC_* at build time).
 */
const clean = (v: string | undefined) => (v ?? "").trim();

export const SUPPORT = {
  /** Where people can write. Defaults to the support@ mailbox on the NAAMPATA domain; set the variable to change it. */
  email: clean(process.env.NEXT_PUBLIC_SUPPORT_EMAIL) || "support@naampata.com",
  /** Display form, e.g. "+92 300 0000000". Empty = no phone row. */
  phone: clean(process.env.NEXT_PUBLIC_SUPPORT_PHONE) || "+92 321 1116966",
  /** Postal address on one or more lines separated by "|". Empty = no address row. */
  address: (clean(process.env.NEXT_PUBLIC_SUPPORT_ADDRESS) || "Ghakhar, Wazirabad|Punjab, Pakistan").split("|").map((l) => l.trim()).filter(Boolean),
  /** Opening hours text, e.g. "Mon – Fri, 9 AM – 5 PM PKT". Empty = no hours row. */
  hours: clean(process.env.NEXT_PUBLIC_SUPPORT_HOURS),
} as const;

/** `tel:` target for a display number: digits and a leading + only. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
