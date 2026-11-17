import { REFERRAL_COOKIE } from "@/constants/affiliate";

/**
 * The ONE list of cookies the website sets (Cookie Policy Section 2, BL 3.19, PRD-02 4.5).
 * The Cookie Policy page and the launch test (PRD-03 4.3) must match this exactly: a new cookie is added here
 * first, and means a new page version (PRD-02 5.5.2).
 */
export const CHOICE_COOKIE_DAYS = 183; // ~6 months, FIXED (B22)
export const CITY_COOKIE_DAYS = 183; // ~6 months, FIXED (B22)
export const SESSION_IDLE_DAYS = 90; // AL 6.3
export const COUNTING_COOKIE_HOURS = 24; // Rulebook 9.2.7

export const COOKIE_NAMES = {
  session: "naampata_session", // TODO(spec): the real name is set by the API (AL 6.3); keep in step.
  city: "np_city",
  choice: "np_consent",
  referral: REFERRAL_COOKIE.name,
  counting: "np_vc", // TODO(spec): the counting cookie is "a random ID with no name attached"; the engineer building view counts sets the final name.
} as const;

export interface SiteCookie {
  name: string;
  lasts: string;
  purpose: string;
  when: string;
  /** Non-essential cookies need a yes where the banner is shown (BL 3.19.3). */
  essential: boolean;
}

export const SITE_COOKIES: readonly SiteCookie[] = [
  { name: COOKIE_NAMES.session, lasts: `Until you sign out, or after ${SESSION_IDLE_DAYS} days of no use`, purpose: "Keeps you signed in to the web app.", when: "When you sign in", essential: true },
  { name: COOKIE_NAMES.city, lasts: "6 months", purpose: "Remembers the city you picked.", when: "When you pick a city", essential: true },
  { name: COOKIE_NAMES.choice, lasts: "6 months", purpose: "Remembers your answer on the cookie banner.", when: "When you answer the banner", essential: true },
  { name: COOKIE_NAMES.referral, lasts: "Up to 90 days", purpose: "Holds an affiliate's code so the affiliate can be credited.", when: "When you arrive through an affiliate's link, after your yes where the banner is shown", essential: false },
  { name: COOKIE_NAMES.counting, lasts: `${COUNTING_COOKIE_HOURS} hours`, purpose: "A random ID, no name attached, so a signed-out visitor is counted once in 24 hours.", when: "On a listing page, after your yes where the banner is shown", essential: false },
];
