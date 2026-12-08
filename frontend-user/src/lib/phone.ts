import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/** Calling codes, E.164 helpers and a generic (length-based) validator. Numbers are stored as +<code><digits>. */
export interface Country { iso: string; name: string; dial: string }

export const COUNTRIES: Country[] = [
  { iso: "PK", name: "Pakistan", dial: "92" }, { iso: "US", name: "United States", dial: "1" }, { iso: "CA", name: "Canada", dial: "1" },
  { iso: "GB", name: "United Kingdom", dial: "44" }, { iso: "AE", name: "United Arab Emirates", dial: "971" }, { iso: "SA", name: "Saudi Arabia", dial: "966" },
  { iso: "IN", name: "India", dial: "91" }, { iso: "BD", name: "Bangladesh", dial: "880" }, { iso: "AF", name: "Afghanistan", dial: "93" },
  { iso: "AU", name: "Australia", dial: "61" }, { iso: "NZ", name: "New Zealand", dial: "64" }, { iso: "DE", name: "Germany", dial: "49" },
  { iso: "FR", name: "France", dial: "33" }, { iso: "IT", name: "Italy", dial: "39" }, { iso: "ES", name: "Spain", dial: "34" },
  { iso: "NL", name: "Netherlands", dial: "31" }, { iso: "BE", name: "Belgium", dial: "32" }, { iso: "CH", name: "Switzerland", dial: "41" },
  { iso: "SE", name: "Sweden", dial: "46" }, { iso: "NO", name: "Norway", dial: "47" }, { iso: "DK", name: "Denmark", dial: "45" },
  { iso: "IE", name: "Ireland", dial: "353" }, { iso: "TR", name: "Turkey", dial: "90" }, { iso: "QA", name: "Qatar", dial: "974" },
  { iso: "KW", name: "Kuwait", dial: "965" }, { iso: "BH", name: "Bahrain", dial: "973" }, { iso: "OM", name: "Oman", dial: "968" },
  { iso: "EG", name: "Egypt", dial: "20" }, { iso: "ZA", name: "South Africa", dial: "27" }, { iso: "NG", name: "Nigeria", dial: "234" },
  { iso: "GH", name: "Ghana", dial: "233" }, { iso: "KE", name: "Kenya", dial: "254" }, { iso: "MY", name: "Malaysia", dial: "60" },
  { iso: "SG", name: "Singapore", dial: "65" }, { iso: "ID", name: "Indonesia", dial: "62" }, { iso: "PH", name: "Philippines", dial: "63" },
  { iso: "CN", name: "China", dial: "86" }, { iso: "JP", name: "Japan", dial: "81" }, { iso: "KR", name: "South Korea", dial: "82" },
  { iso: "LK", name: "Sri Lanka", dial: "94" }, { iso: "NP", name: "Nepal", dial: "977" }, { iso: "BR", name: "Brazil", dial: "55" },
  { iso: "MX", name: "Mexico", dial: "52" }, { iso: "RU", name: "Russia", dial: "7" },
];

export const DEFAULT_COUNTRY = "PK";

export const flagOf = (iso: string) => String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
export const countryByIso = (iso?: string) => COUNTRIES.find((c) => c.iso === iso?.toUpperCase()) ?? COUNTRIES[0];

/** Split a stored E.164 into country + national digits (longest dial code wins; falls back to the default country). */
export function splitPhone(e164: string | undefined | null, fallbackIso = DEFAULT_COUNTRY): { iso: string; national: string } {
  const raw = (e164 ?? "").trim();
  const digits = raw.replace(/\D/g, "");
  if (!digits) return { iso: fallbackIso, national: "" };
  if (!raw.startsWith("+")) return { iso: fallbackIso, national: digits };
  const hit = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => digits.startsWith(c.dial));
  if (!hit) return { iso: fallbackIso, national: digits };
  const shared = countryByIso(fallbackIso).dial === hit.dial; // +1 is shared by US and CA
  return { iso: shared ? fallbackIso : hit.iso, national: digits.slice(hit.dial.length) };
}

/** Build "+<code><digits>"; a leading 0 (trunk prefix) is dropped. Empty national gives "". */
export function toE164(iso: string, national: string): string {
  const d = national.replace(/\D/g, "").replace(/^0+/, "");
  return d ? `+${countryByIso(iso).dial}${d}` : "";
}

/** Generic E.164 check: + then 7-15 digits in total, first digit not 0. */
export const isE164 = (v: string) => /^\+[1-9]\d{6,14}$/.test(v);

/**
 * BL 4.7.1 display: the one way a number is shown to people. NANP (+1) reads "+1 512-555-0101";
 * every other country uses the international format ("+92 42 35550103"). The stored E.164 and the tel: link never change.
 * A value that is not stored with a "+" is read with `defaultIso` (the listing's country); anything unreadable is returned as is.
 */
export function formatPhoneDisplay(value: string | null | undefined, defaultIso?: string): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  try {
    const p = parsePhoneNumberFromString(raw, raw.startsWith("+") ? undefined : (defaultIso?.toUpperCase() as CountryCode | undefined));
    if (!p || !p.isPossible()) return raw;
    if (p.countryCallingCode === "1" && p.nationalNumber.length === 10) { const n = p.nationalNumber; return `+1 ${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6)}`; }
    return p.formatInternational();
  } catch {
    return raw;
  }
}

/** Normalised E.164 for storing; undefined when the text is not a possible number in that region. */
export function normalizeE164(value: string, defaultIso?: string): string | undefined {
  const p = parsePhoneNumberFromString(value.trim(), value.trim().startsWith("+") ? undefined : (defaultIso?.toUpperCase() as CountryCode | undefined));
  return p?.isPossible() ? p.number : undefined;
}
