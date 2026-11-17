/**
 * The seven legal pages 01-07 (PRD-02 4.2); /refunds and /dpa are redirects, not pages (4.2.1, next.config.ts). Wording is supplied by the lawyer (PRD-02 4.1); only the structure lives here.
 * version/changedOn are placeholders until the admin panel publishes versions (PRD-02 4.9, 5.5.7).
 * /affiliate-policy was reserved (PRD-02 4.7); it is published now that the client has supplied its text.
 */
export type LegalSection = { heading: string; lines?: readonly string[] };
export type LegalPageDef = { slug: string; title: string; published: boolean; version: string; changedOn: string; sections: readonly LegalSection[] };
/** Footer link texts for the two redirect addresses (PRD-02 4.2.1). */
export const LEGAL_REDIRECTS = [
  { href: "/refunds", label: "Refunds" },
  { href: "/dpa", label: "Customer data" },
] as const;

export const LEGAL_ENTITY = {
  // TODO(spec): legal entity name, registered address and data-protection contact come from the lawyer (PRD-02 4.1.2, 4.3.5).
  name: "NAAMPATA (legal entity name to be confirmed)",
  contactHref: "/contact",
} as const;

const V = "0.1-draft";
const D = "2026-11-01";

export const LEGAL_PAGES = [
  {
    slug: "privacy", title: "Privacy Policy", published: true, version: V, changedOn: D,
    sections: [
      { heading: "What we collect and why" },
      { heading: "How we use listing and item numbers", lines: ["NAAMPATA analyses listing and item numbers inside NAAMPATA to run and improve the platform. A one-person business's numbers can count as personal data in some countries."] },
      { heading: "Who can see what", lines: [
        "Admin staff can see who follows a listing and who saved a listing or item. Every look is logged. A business sees followers only, never savers.",
        "NAAMPATA never records who viewed or shared anything.",
        "A request is sent only to matching businesses. Free businesses see a short summary; Paid businesses see it in full. Your name stays hidden until you reply.",
      ] },
      { heading: "Chats", lines: ["Chats are not end-to-end encrypted. Moderators can read a chat only for a report, a legal request or a safety check, and every look is logged. Chats are never used for advertising."] },
      { heading: "Analytics and cookies", lines: ["No outside analytics product receives user data. See the Cookie Policy for the full list."] },
      { heading: "Marketing email", lines: ["We send marketing email only to people who said yes. You can stop it at any time with one click. Your yes or no is kept as a consent record for 7 years."] },
      { heading: "How long we keep data" },
      { heading: "Your rights, your data and deleting your account", lines: ["Delete your account at /delete-account or in Settings. Export your data from Settings."] },
      { heading: "People in other countries" },
      { heading: "Contact and data-protection representative" },
    ],
  },
  { slug: "terms", title: "Terms of Service", published: true, version: V, changedOn: D,
    sections: [{ heading: "Who these terms are for" }, { heading: "Your account" }, { heading: "What you may post" }, { heading: "Reviews and requests" }, { heading: "Suspension and deletion" }, { heading: "Changes to these terms" }] },
  { slug: "business-terms", title: "Business Terms of Service", published: true, version: V, changedOn: D,
    sections: [{ heading: "Extra rules for businesses that list" }, { heading: "Your listing and its items" }, { heading: "Plans and paid days" }, { heading: "Suspension, deletion and recovery" }, { heading: "Your content and your customers' data" }] },
  { slug: "content-policy", title: "Content Moderation Policy", published: true, version: V, changedOn: D,
    sections: [{ heading: "What may be posted" }, { heading: "What is removed" }, { heading: "How to appeal", lines: ["Use the Appeal button on the removal notice."] }] },
  { slug: "cookies", title: "Cookie Policy", published: true, version: V, changedOn: D, sections: [] },
  { slug: "affiliate-policy", title: "Affiliate Commission Policy", published: true, version: "0.0", changedOn: "", sections: [] },
  { slug: "copyright", title: "Copyright Policy", published: true, version: V, changedOn: D,
    sections: [
      { heading: "What a complaint must include", lines: ["Your name, your email, the NAAMPATA link to the listing or item, and what was copied and why it is yours."] },
      { heading: "What happens next", lines: ["We email a 6-digit code to confirm your address. The complaint then goes to the top of the review queue, and you get one email when it is decided."] },
      { heading: "If your content was removed", lines: ["Use the Appeal button on the removal notice."] },
    ] },
] as const satisfies readonly LegalPageDef[];

export type LegalSlug = (typeof LEGAL_PAGES)[number]["slug"];

// The cookie list lives in constants/cookies.ts (one place, PRD-02 4.5).
export { SITE_COOKIES } from "@/constants/cookies";
