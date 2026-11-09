import { z } from "zod";
import { AL, AL_TEXT } from "@/constants/auth";

/**
 * AL 4.1 name rule: letters in any script (Urdu allowed), spaces, hyphens, apostrophes. No digits,
 * symbols, links or emoji. Stored exactly as typed, never transliterated.
 */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u;

/** AL 4.1: leading and trailing spaces removed; repeated spaces reduced to one. */
export const normaliseName = (v: string) => v.trim().replace(/\s+/g, " ");

// TODO(spec): AL 4.1 gives one error per name field ("Enter your first name"), so an invalid
// character shows the same line as an empty field. Confirm whether a separate wording is wanted.
export const nameField = (message: string) =>
  z
    .string()
    .transform(normaliseName)
    .pipe(z.string().min(1, message).max(AL.NAME_MAX, message).regex(NAME, message));

// TODO(spec): AL 4.1 says the email is "stored lowercase", AL 6.4 says it is "stored exactly as typed".
// The web app follows AL 4.1 (the field rule) and sends lowercase; the API decides storage.
export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, AL_TEXT.emailInvalid)
  .max(AL.EMAIL_MAX, AL_TEXT.emailInvalid)
  .email(AL_TEXT.emailInvalid);

/** AL 4.1 / AL 6.2: 8–64 characters, any characters. The compromised-list check runs on the API (TS 6.3). */
export const passwordField = z.string().min(AL.PASSWORD_MIN, AL_TEXT.passwordShort).max(AL.PASSWORD_MAX, AL_TEXT.passwordShort);

const sameAsEmail = (password: string, email: string) => !!email && password.trim().toLowerCase() === email.trim().toLowerCase();

export const signInSchema = z.object({
  email: emailField,
  // TODO(spec): AL 4.3 gives no wording for an empty password; this line is ours.
  password: z.string().min(1, "Enter your password"),
});
export type SignInValues = z.infer<typeof signInSchema>;

export const joinSchema = z
  .object({
    email: emailField,
    firstName: nameField(AL_TEXT.firstNameRequired),
    lastName: nameField(AL_TEXT.lastNameRequired),
    password: passwordField,
    marketingOptIn: z.boolean(),
  })
  .refine((v) => !sameAsEmail(v.password, v.email), { path: ["password"], message: AL_TEXT.passwordIsEmail });
export type JoinValues = z.input<typeof joinSchema>;
export type JoinOutput = z.output<typeof joinSchema>;

export const forgotSchema = z.object({ email: emailField });
export type ForgotValues = z.infer<typeof forgotSchema>;

/** AL 4.4 / AL 3.8.1: New password + Confirm. The account email is passed so "can't be your email" works. */
export function newPasswordSchema(email?: string) {
  return z
    .object({ password: passwordField, confirm: z.string() })
    .refine((v) => !sameAsEmail(v.password, email ?? ""), { path: ["password"], message: AL_TEXT.passwordIsEmail })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: AL_TEXT.passwordsDontMatch });
}
export type NewPasswordValues = z.infer<ReturnType<typeof newPasswordSchema>>;

/** AL 3.8: current password, then the new one. */
export function changePasswordSchema(email: string) {
  return z
    .object({ current: z.string().min(1, AL_TEXT.wrongPassword), next: passwordField })
    .refine((v) => !sameAsEmail(v.next, email), { path: ["next"], message: AL_TEXT.passwordIsEmail });
}
export type ChangePasswordValues = z.infer<ReturnType<typeof changePasswordSchema>>;

/** AL 3.2 step 4/5: the one screen after a new Google/Apple account. Names only when the provider sent none. */
export type ConsentValues = { firstName: string; lastName: string; marketingOptIn: boolean };
export function consentSchema(needsName: boolean): z.ZodType<ConsentValues, ConsentValues> {
  const name = (message: string) => (needsName ? nameField(message) : z.string());
  return z.object({
    firstName: name(AL_TEXT.firstNameRequired),
    lastName: name(AL_TEXT.lastNameRequired),
    marketingOptIn: z.boolean(),
  });
}

export const nameSchema = z.object({
  firstName: nameField(AL_TEXT.firstNameRequired),
  lastName: nameField(AL_TEXT.lastNameRequired),
});
export type NameValues = z.input<typeof nameSchema>;

// TODO(spec): AL 3.10 names no phone format; the phone library lives in the Technical Stack.
// E.164 is accepted here until that library is wired in.
export const phoneSchema = z.object({
  phone: z.string().trim().regex(/^\+[1-9]\d{6,14}$/, "Use international format, e.g. +15125550123"),
});

/** Strength meter for feedback only (AL 4.1); the API's compromised-password check is the real rule. */
export function passwordStrength(pw: string): 0 | 1 | 2 | 3 | 4 {
  let s = 0;
  if (pw.length >= AL.PASSWORD_MIN) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^\w\s]/.test(pw)) s++;
  return s as 0 | 1 | 2 | 3 | 4;
}
