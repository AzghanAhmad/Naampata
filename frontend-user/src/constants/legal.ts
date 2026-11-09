/**
 * The nine legal pages (PRD-02 4.2). Wording is supplied by the lawyer (PRD-02 4.1); only the structure lives here.
 * version/changedOn are placeholders until the admin panel publishes versions (PRD-02 4.9, 5.5.7).
 * /affiliate-policy is reserved and stays unpublished with no links to it (PRD-02 4.7).
 */
export type LegalSection = { heading: string; lines?: readonly string[] };
export type LegalPageDef = { slug: string; title: string; published: boolean; version: string; changedOn: string; sections: readonly LegalSection[] };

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
    sections: [{ heading: "Extra rules for businesses that list" }, { heading: "Your listing and its items" }, { heading: "Plans and paid days" }, { heading: "Suspension, deletion and recovery" }, { heading: "Data processing", lines: ["The Data Processing Agreement applies automatically to every business customer."] }] },
  { slug: "refunds", title: "Subscription Refund Policy", published: true, version: V, changedOn: D, sections: [] },
  { slug: "content-policy", title: "Content Moderation Policy", published: true, version: V, changedOn: D,
    sections: [{ heading: "What may be posted" }, { heading: "What is removed" }, { heading: "How to appeal", lines: ["Use the Appeal button on the removal notice."] }] },
  { slug: "cookies", title: "Cookie Policy", published: true, version: V, changedOn: D, sections: [] },
  { slug: "dpa", title: "Data Processing Agreement", published: true, version: V, changedOn: D,
    sections: [{ heading: "Scope and roles" }, { heading: "Security and sub-processors" }, { heading: "Data subject requests and deletion" }, { heading: "Printing a copy", lines: ["This agreement applies automatically. No signing or email is needed. Print this page if you need a copy."] }] },
  { slug: "copyright", title: "IP, Copyright and DMCA Policy", published: true, version: V, changedOn: D,
    sections: [
      { heading: "What a complaint must include", lines: ["Your name, your email, the NAAMPATA link to the listing or item, and what was copied and why it is yours."] },
      { heading: "What happens next", lines: ["We email a 6-digit code to confirm your address. The complaint then goes to the top of the review queue, and you get one email when it is decided."] },
      { heading: "If your content was removed", lines: ["Use the Appeal button on the removal notice."] },
    ] },
  { slug: "affiliate-policy", title: "Affiliate Commission Policy", published: false, version: "0.0", changedOn: "", sections: [] },
] as const satisfies readonly LegalPageDef[];

export type LegalSlug = (typeof LEGAL_PAGES)[number]["slug"];

/** Cookies the site actually sets; the Cookie Policy renders from this list (PRD-02 4.5). Add a row when a tool is added. */
export const SITE_COOKIES = [
  { name: "naampata_session", purpose: "Keeps you signed in.", lasts: "Until you sign out or the session expires" },
  { name: "naampata.cookieConsent (browser storage)", purpose: "Remembers your cookie choice.", lasts: "Until you clear it" },
] as const;
