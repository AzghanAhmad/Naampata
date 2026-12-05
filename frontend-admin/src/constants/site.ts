/** NAAMPATA contact details shown in the admin panel. Override with NEXT_PUBLIC_SUPPORT_* (rebuild to apply). */
const clean = (v: string | undefined) => (v ?? "").trim();

export const SUPPORT = {
  email: clean(process.env.NEXT_PUBLIC_SUPPORT_EMAIL) || "support@naampata.com",
  phone: clean(process.env.NEXT_PUBLIC_SUPPORT_PHONE) || "+92 321 1116966",
  address: clean(process.env.NEXT_PUBLIC_SUPPORT_ADDRESS) || "Ghakhar, Wazirabad, Punjab, Pakistan",
} as const;

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
