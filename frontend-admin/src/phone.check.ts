import { formatPhoneDisplay } from "./lib/phone";

const cases: Array<[string, string]> = [
  [formatPhoneDisplay("+15125550101"), "+1 512-555-0101"],
  [formatPhoneDisplay("+924235550103"), "+92 42 35550103"],
  [formatPhoneDisplay("+92•••03"), "+92•••03"],
  [formatPhoneDisplay(undefined), ""],
];
for (const [got, want] of cases) if (got !== want) throw new Error(`phone check: got "${got}", wanted "${want}"`);
