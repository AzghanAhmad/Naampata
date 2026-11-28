export const SESSION_COOKIE = "naampata_session";

/** Signed-in-only pages live under /account (Technical Stack 3.9). */
export const PROTECTED_PREFIX = "/account";
export const BUSINESS_PREFIX = "/account/business";
/** Pages a signed-in person is sent away from (they already have a session). */
export const AUTH_ROUTES = ["/login", "/register"];
/**
 * Steps reachable with or without a session. Forgot password stays open while signed in because a
 * Google/Apple-only account sets its first password through it (AL 3.8, AL 13).
 */
export const AUTH_FLOW_ROUTES = ["/forgot-password", "/reset-password", "/verify", "/verify-email", "/join/consent", "/link-account", "/password-required", "/recover", "/provider-callback", "/undo-email"];

/**
 * AL constants (AL 11.3). They are Platform Settings values the API owns; the copies here only drive
 * on-screen text and timers. TODO(spec): serve them from the API settings endpoint (AL 11.3 says a
 * change takes effect within 5 minutes, which a shipped bundle cannot honour).
 */
export const AL = {
  OTP_LENGTH: 6,
  OTP_EXPIRY_MIN: 10,
  OTP_MAX_TRIES: 5,
  OTP_RESEND_SECONDS: 60,
  OTP_PER_HOUR: 5,
  OTP_PER_DAY: 10,
  OTP_IP_PER_HOUR: 20,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 64,
  ACCOUNT_LOCK_ATTEMPTS: 5,
  ACCOUNT_LOCK_WINDOW_MIN: 15,
  ACCOUNT_LOCK_MINUTES: 30,
  LOGIN_IP_FAILS_PER_HOUR: 50,
  SESSION_IDLE_DAYS: 90,
  NAME_CHANGES_PER_30D: 5,
  PHONE_RELEASE_DAYS: 90,
  /** AL 3.9 step 4: the Undo button works once, for 7 days. */
  UNDO_EMAIL_DAYS: 7,
  /** AL 4.5: Country changes at most once per rolling 24 hours. */
  COUNTRY_CHANGE_HOURS: 24,
  /** AL 13: after 3 sends the code screen suggests checking spam. */
  SENDS_BEFORE_SPAM_HINT: 3,
  /** Rulebook 11.2.1 DELETION_RECOVERY_DAYS. */
  DELETION_RECOVERY_DAYS: 30,
  /** Rulebook 11.8.5 DATA_EXPORT_COOLDOWN_DAYS. */
  DATA_EXPORT_COOLDOWN_DAYS: 7,
  EMAIL_MAX: 254,
  NAME_MAX: 50,
  CONTACT_SUBJECT_MAX: 120,
  CONTACT_MESSAGE_MAX: 2000,
} as const;

/** Exact on-screen wording from the AL specification. Keep these verbatim. */
export const AL_TEXT = {
  // AL 4.1 join field errors
  emailInvalid: "Enter a valid email",
  emailNotAllowed: "This email service is not allowed",
  firstNameRequired: "Enter your first name",
  lastNameRequired: "Enter your last name",
  passwordShort: "Use at least 8 characters",
  passwordCommon: "This password is too common",
  passwordIsEmail: "Your password can't be your email",
  // AL 3.1 / 4.1
  marketingBox: "Email me news and offers from NAAMPATA.",
  agreeButton: "Agree and join",
  consentLine: "By joining you confirm you are 18 or over and agree to the Terms of Service and Privacy Policy.",
  // AL 4.2 code screen
  codeSentTo: (masked: string) => `We sent a code to ${masked}`,
  resend: "Resend code",
  changeEmail: "Change email",
  codeWrong: "That code isn't right. Check it and try again.",
  codeExpired: "This code has expired. Tap Resend code.",
  codeTooManyTries: "Too many wrong tries. Tap Resend code for a new one.",
  // AL 6.1
  tooManyAttempts: "Too many attempts. Try again later.",
  // AL 13
  spamHint: "Check spam, or try another email",
  codeDelayed: "Code delayed, trying again",
  providerDown: "Temporarily unavailable",
  // AL 6.2
  wrongCredentials: "Wrong email or password",
  accountLocked: "Too many attempts. Try again in 30 minutes, or reset your password.",
  // AL 3.7
  resetNeutral: "If an account exists, a code has been sent.",
  // AL 3.8 / 3.9
  wrongPassword: "Wrong password.",
  emailCantBeUsed: "This email can't be used.",
  // AL 3.8.1
  leakedPassword: "Your password was found in a data leak. Choose a new one.",
  // AL 4.4
  passwordsDontMatch: "The two passwords don't match.",
  // AL 5.2
  pleaseSignIn: "Please sign in",
  // AL 5.1
  verifyToPost: "Verify to post",
  // AL 3.9A
  addAnotherMethod: "Add another way to sign in first.",
  // AL 4.8
  historyIntro: "A record of changes to your account. It can't be edited or cleared.",
  historyEmpty: "Nothing here yet.",
  historyError: "Couldn't load your history. Try again.",
  // AL 13
  nameNotAllowed: "This name isn't allowed.",
  nameLimit: (date: string) => `You can change your name again on ${date}.`,
  undoExpired: "This link has expired. Contact us.",
  // AL 4.3
  newHere: "New here?",
  // Rulebook 8.3.1.2
  notificationsLocked: "Messages about your account, payments, security and your own content can't be turned off.",
  marketingSwitch: "News and offers from NAAMPATA (email)",
} as const;
