import { z } from "zod";

/** AP 8.1: ADMIN_PASSWORD_MIN = 12; the 64-character maximum comes from Accounts & Login. The API checks both again. */
export const ADMIN_PASSWORD_MIN = 12;
export const ADMIN_PASSWORD_MAX = 64;

export const passwordStepSchema = z.object({
  email: z.string().trim().min(1, "Enter your work email").email("Enter a valid email address"),
  password: z.string().min(ADMIN_PASSWORD_MIN, "Admin passwords have at least 12 characters").max(ADMIN_PASSWORD_MAX, "Passwords have at most 64 characters"),
});
export type PasswordStepForm = z.infer<typeof passwordStepSchema>;

/** A new password chosen at first sign-in or after a forced reset. */
export const newPasswordSchema = z
  .object({
    password: z.string().min(ADMIN_PASSWORD_MIN, "Admin passwords have at least 12 characters").max(ADMIN_PASSWORD_MAX, "Passwords have at most 64 characters"),
    confirm: z.string().min(1, "Type the password again"),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two passwords do not match" });
export type NewPasswordForm = z.infer<typeof newPasswordSchema>;

/** The API issues codes as four groups of five (XXXXX-XXXXX-XXXXX-XXXXX) and compares them with the dashes; typed without dashes is fixed here. */
export function normalizeRecoveryCode(raw: string): string {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return compact.length === 20 ? (compact.match(/.{5}/g) ?? []).join("-") : raw.trim().toUpperCase();
}

export const recoverySchema = z.object({
  code: z
    .string()
    .trim()
    .refine((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, "").length === 20, "Recovery codes have 20 letters and numbers"),
});
export type RecoveryForm = z.input<typeof recoverySchema>;
