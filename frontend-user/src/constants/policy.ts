/**
 * Numbers and exact wordings the legal pages no longer print, so the app shows them itself
 * (must-pass checks L12-L15). Mirrors of admin settings; the API is the source of truth.
 */
export const POLICY = {
  /** Rulebook 3.11.3 RESTRICTION_DAYS ("7-day restriction"). */
  RESTRICTION_DAYS: 7,
  /** Rulebook 3.11.3 SUSPENSION_DAYS. TODO(spec): default value not stated; confirm with the admin settings. */
  SUSPENSION_DAYS: 30,
  /** Rulebook 3.7 / RV 3.3 REVIEW_EDIT_HOURS, counted from the moment the review is publicly visible. */
  REVIEW_EDIT_HOURS: 24,
  /** RQ REQUEST_LIFE_DAYS. TODO(spec): mock value; the real end time comes from the Request's own expiry. */
  REQUEST_LIFE_DAYS: 7,
  /** Rulebook 3.10.8 APPEAL_TEXT_MAX. */
  APPEAL_TEXT_MAX: 1000,
  APPEAL_ADDRESS_MAX: 200,
} as const;

/** PRD-02 4.8.1 as changed by W34: the good-faith tick-box, word for word. */
export const COPYRIGHT_COMPLAINT_TICK =
  "I believe in good faith that this use is not allowed by the owner, the owner's agent, or by law. The information here is accurate, and I am the owner or allowed to act for the owner. I say this under penalty of perjury (in the United States, lying here is a crime).";

/** Rulebook 3.10.9 as changed by R27: the copyright appeal tick-box, word for word. */
export const COPYRIGHT_APPEAL_TICK =
  "I believe in good faith the content was removed by mistake or wrongly identified. I agree that a court in the United States, or where NAAMPATA is based, may decide a dispute with the person who complained. I will accept court papers from that person or their agent. I say this under penalty of perjury.";

export const COPYRIGHT_APPEAL_SENT_NOTE = "Your appeal, name, address and phone number will be sent to the person who complained.";

/** AL 3.12: fallback while the admin-edited list (AP 4.14 SUPPORT_TOPICS) is not reachable. */
export const SUPPORT_TOPICS_FALLBACK = ["My account", "My listing", "Payments", "Report a problem", "Feedback", "Something else"];

/** AL 3.13 / A21. */
export const SAFETY = {
  title: "Safety checks",
  /** Bump when the screen's wording changes: everyone is asked again (AL 3.13 item 5). */
  version: "2026-11-a",
  nameNotAllowed: "This name isn't allowed. Change your name in Settings, then try again.",
  noConnection: "No connection. Try again.",
} as const;

/** Rulebook 3.4 / SF 3.2 / S3: every hide, removal or rejection notice says who decided. */
export const DECIDED_BY_LABEL = { AUTO: "Decided automatically", PERSON: "Decided by a person" } as const;

/** W33: what stays usable in read-only use after "Not now" on a legal change. */
export const READ_ONLY_ALLOWED = ["REPORT", "BLOCK", "APPEAL"] as const;
export const LEGAL_BLOCKED_TAP = "Please accept the updated terms to do this.";
