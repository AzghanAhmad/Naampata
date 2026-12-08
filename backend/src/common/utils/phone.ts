import { CountryCode, parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * A number as typed becomes E.164 ("+15125550101") so every screen can format it (BL 4.7.1). A number without a "+" is read
 * with `region` (the listing's country). Text that is not a possible number is returned unchanged so validation stays with the DTO.
 */
export function toE164(raw: string | null | undefined, region?: string | null): string | null | undefined {
  if (!raw) return raw;
  const text = raw.trim().replace(/^00/, "+");
  const parsed = parsePhoneNumberFromString(text, text.startsWith("+") ? undefined : ((region?.toUpperCase() as CountryCode | undefined) ?? undefined));
  return parsed?.isPossible() ? parsed.number : raw;
}
