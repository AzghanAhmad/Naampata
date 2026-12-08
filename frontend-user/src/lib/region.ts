/** Time zone to country for the zones this site's visitors most often have. Only a fallback when the browser language has no region. */
const ZONE_COUNTRY: Record<string, string> = {
  "Asia/Karachi": "PK",
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Dhaka": "BD",
  "Asia/Dubai": "AE",
  "Asia/Riyadh": "SA",
  "Asia/Qatar": "QA",
  "Asia/Kuwait": "KW",
  "Asia/Muscat": "OM",
  "Asia/Bahrain": "BH",
  "Asia/Kathmandu": "NP",
  "Asia/Colombo": "LK",
  "Asia/Singapore": "SG",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Jakarta": "ID",
  "Asia/Manila": "PH",
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Asia/Shanghai": "CN",
  "Asia/Hong_Kong": "HK",
  "Asia/Istanbul": "TR",
  "Africa/Accra": "GH",
  "Africa/Lagos": "NG",
  "Africa/Nairobi": "KE",
  "Africa/Johannesburg": "ZA",
  "Africa/Cairo": "EG",
  "Africa/Casablanca": "MA",
  "Africa/Addis_Ababa": "ET",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Kampala": "UG",
  "Europe/London": "GB",
  "Europe/Dublin": "IE",
  "Europe/Paris": "FR",
  "Europe/Berlin": "DE",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/Amsterdam": "NL",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Sao_Paulo": "BR",
  "America/Mexico_City": "MX",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Pacific/Auckland": "NZ",
};

/**
 * AL 3.1 step 7: the device's region setting, sent as a hint. First the region of the browser language (en-PK -> PK),
 * then the time zone. Never asks the person; the API validates it and falls back to the visitor's IP when this is empty.
 */
export function regionHint(): string | undefined {
  try {
    const languages = typeof navigator !== "undefined" ? [...(navigator.languages ?? []), navigator.language] : [];
    languages.push(Intl.DateTimeFormat().resolvedOptions().locale);
    for (const tag of languages) {
      const region = tag ? new Intl.Locale(tag).region : undefined;
      if (region && /^[A-Z]{2}$/.test(region)) return region;
    }
    return ZONE_COUNTRY[Intl.DateTimeFormat().resolvedOptions().timeZone];
  } catch {
    return undefined;
  }
}
