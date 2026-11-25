/** Marketing email links may only point at the NAAMPATA site (AP 4.17). */
export const ALLOWED_LINK_PREFIX = "https://naampata.com";

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>"')]+/gi;

/** Returns every link in the text that does not start with https://naampata.com (exactly that host). */
export function foreignLinks(text: string): string[] {
  const found = text.match(URL_RE) ?? [];
  return found.filter((u) => {
    if (!u.startsWith(ALLOWED_LINK_PREFIX)) return true;
    const next = u.charAt(ALLOWED_LINK_PREFIX.length);
    return !(next === "" || next === "/" || next === "?" || next === "#");
  });
}

export const MARKETING_PAUSED_KEY = "marketing.paused";
export const PAUSED_MESSAGE = "Marketing email is paused. Restart it first.";
export const NO_RECIPIENTS_MESSAGE = "Nobody in this group has said yes to marketing email.";
