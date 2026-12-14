import { ApiError, errorMessage } from "@/lib/api-client";
import { AL_TEXT } from "@/constants/auth";
import { formatDate } from "@/lib/format";

/**
 * API error codes mapped to the exact AL wording, so the screen never depends on server text.
 * Codes not listed fall back to the API's message.
 */
const TEXT: Record<string, string> = {
  INVALID_CREDENTIALS: AL_TEXT.wrongCredentials,
  ACCOUNT_LOCKED: AL_TEXT.accountLocked,
  // TODO(spec): AL 6.2 gives no wording for the per-IP wait (LOGIN_IP_FAILS_PER_HOUR); the lock line is reused.
  IP_LIMITED: AL_TEXT.accountLocked,
  RATE_LIMITED: AL_TEXT.tooManyAttempts,
  CODE_INVALID: AL_TEXT.codeWrong,
  CODE_EXPIRED: AL_TEXT.codeExpired,
  CODE_TOO_MANY_TRIES: AL_TEXT.codeTooManyTries,
  EMAIL_INVALID: AL_TEXT.emailInvalid,
  EMAIL_NOT_ALLOWED: AL_TEXT.emailNotAllowed,
  PASSWORD_TOO_SHORT: AL_TEXT.passwordShort,
  PASSWORD_TOO_COMMON: AL_TEXT.passwordCommon,
  PASSWORD_IS_EMAIL: AL_TEXT.passwordIsEmail,
  WRONG_PASSWORD: AL_TEXT.wrongPassword,
  EMAIL_CANT_BE_USED: AL_TEXT.emailCantBeUsed,
  NAME_NOT_ALLOWED: AL_TEXT.nameNotAllowed,
  LAST_METHOD: AL_TEXT.addAnotherMethod,
  LINK_EXPIRED: AL_TEXT.undoExpired,
  SESSION_EXPIRED: AL_TEXT.pleaseSignIn,
  PROVIDER_DOWN: AL_TEXT.providerDown,
  NETWORK_ERROR: "We couldn't reach NAAMPATA. Check your connection and try again.",
  SESSION_LOAD_FAILED: "You're signed in, but we couldn't load your account. Refresh the page.",
  SESSION_SERVER_ERROR: "NAAMPATA had a problem on our side while loading your account. Please try again in a moment.",
  SERVER_ERROR: "NAAMPATA had a problem on our side. Please try again in a moment.",
  COUNTRY_CHANGE_LIMIT: "You can change your country once every 24 hours.",
  NOT_AVAILABLE: "This isn't available yet.",
};

export function errorCode(err: unknown) {
  return err instanceof ApiError ? err.code : undefined;
}

export function authErrorText(err: unknown, fallback?: string) {
  const code = errorCode(err);
  if (code === "NAME_CHANGE_LIMIT" && err instanceof ApiError) return AL_TEXT.nameLimit(formatDate(err.message));
  if (code && TEXT[code]) return TEXT[code];
  if (err instanceof ApiError && err.status >= 500 && !fallback) return TEXT.SERVER_ERROR;
  return errorMessage(err, fallback);
}

/** Which form field an API error belongs under (AL 4: error text shows under the field). */
export function fieldForError(err: unknown): "email" | "password" | null {
  const code = errorCode(err);
  if (code === "EMAIL_NOT_ALLOWED" || code === "EMAIL_INVALID") return "email";
  if (code === "PASSWORD_TOO_COMMON" || code === "PASSWORD_IS_EMAIL" || code === "PASSWORD_TOO_SHORT") return "password";
  return null;
}

/** AL 6.5 bot challenge. */
export const isBotChallenge = (err: unknown) => errorCode(err) === "BOT_CHALLENGE_REQUIRED";
