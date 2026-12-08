import { formatPhoneDisplay, normalizeE164 } from "./phone";

const cases: Array<[string, string]> = [
  [formatPhoneDisplay("+15125550101"), "+1 512-555-0101"],
  [formatPhoneDisplay("+9242355501" + "03"), "+92 42 35550103"],
  [formatPhoneDisplay("0300 1234567", "PK"), "+92 300 1234567"],
  [formatPhoneDisplay("junk"), "junk"],
  [formatPhoneDisplay(null), ""],
  [normalizeE164("(512) 555-0101", "US") ?? "", "+15125550101"],
];
for (const [got, want] of cases) if (got !== want) throw new Error(`phone check: got "${got}", wanted "${want}"`);
