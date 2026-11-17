import { z } from "zod";
import { AF } from "@/constants/affiliate";

export const onlyDigits = (s: string) => s.replace(/\D/g, "");

/** AF 4.1: dashes are added by the screen, never typed: 12345-1234567-1. */
export function formatCnic(raw: string) {
  const d = onlyDigits(raw).slice(0, AF.CNIC_DIGITS);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join("-");
}

export const cleanIban = (s: string) => s.replace(/\s/g, "").toUpperCase();

/** Standard IBAN check digits (mod 97). */
function ibanChecksumOk(iban: string) {
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const c of v) rem = (rem * 10 + Number(c)) % 97;
  }
  return rem === 1;
}

export const isPakistaniIban = (s: string) => {
  const v = cleanIban(s);
  return /^PK\d{2}[A-Z0-9]{20}$/.test(v) && v.length === AF.IBAN_LENGTH && ibanChecksumOk(v);
};

/** Shows only the last 4, for places where the full number should not sit on screen. */
export const maskTail = (s: string, keep = 4) => (s.length <= keep ? s : `${"•".repeat(Math.max(0, s.length - keep))}${s.slice(-keep)}`);

export const phoneSchema = z.object({
  phone: z.string().refine((v) => /^3\d{9}$/.test(onlyDigits(v)), "Enter a Pakistani WhatsApp number."),
});

export const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") });

const holder = z.string().trim().min(AF.NAME_MIN, "Enter the name on the bank account.").max(AF.NAME_MAX, "Enter the name on the bank account.");
const iban = z.string().refine(isPakistaniIban, "Enter a valid Pakistani IBAN. It starts with PK and has 24 characters.");

export const detailsSchema = z.object({
  cnic: z.string().refine((v) => onlyDigits(v).length === AF.CNIC_DIGITS, "Enter your 13-digit CNIC number."),
  iban,
  accountHolder: holder,
  over18: z.boolean().refine((v) => v, "You must be 18 or older to join."),
  agreedPolicy: z.boolean().refine((v) => v, "Please agree to the policy to join."),
});
export type DetailsForm = z.infer<typeof detailsSchema>;

export const bankSchema = z.object({ iban, accountHolder: holder });
export type BankForm = z.infer<typeof bankSchema>;
