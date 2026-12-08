import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/**
 * BL 4.7.1 display: NANP (+1) reads "+1 512-555-0101"; every other country uses the international format
 * ("+92 42 35550103"). Stored values and tel: links never change. A value with no "+" is read with `defaultIso`;
 * anything unreadable (including masked numbers) is returned as is.
 */
export function formatPhoneDisplay(value: string | null | undefined, defaultIso?: string): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  try {
    const p = parsePhoneNumberFromString(raw, raw.startsWith("+") ? undefined : (defaultIso?.toUpperCase() as CountryCode | undefined));
    if (!p || !p.isPossible()) return raw;
    if (p.countryCallingCode === "1" && p.nationalNumber.length === 10) {
      const n = p.nationalNumber;
      return `+1 ${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`;
    }
    return p.formatInternational();
  } catch {
    return raw;
  }
}
