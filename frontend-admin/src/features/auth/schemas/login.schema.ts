import { z } from "zod";

/** AP 8.1: ADMIN_PASSWORD_MIN = 12; the 64-character maximum comes from Accounts & Login. */
export const passwordStepSchema = z.object({
  email: z.string().trim().min(1, "Enter your work email").email("Enter a valid email address"),
  password: z.string().min(12, "Admin passwords have at least 12 characters").max(64, "Passwords have at most 64 characters"),
});
export type PasswordStepForm = z.infer<typeof passwordStepSchema>;

export const recoverySchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z0-9]{4}-?[A-Z0-9]{4}-?[A-Z0-9]{4}-?[A-Z0-9]{4}$/.test(v), "Recovery codes have 16 letters and numbers"),
});
export type RecoveryForm = z.input<typeof recoverySchema>;
