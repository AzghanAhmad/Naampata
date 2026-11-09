import { z } from "zod";

const URL_PATTERN = /\bhttps?:\/\/[^\s)>\]]+/gi;
const ALLOWED_PREFIX = "https://naampata.com";

export function isAllowedLink(link: string): boolean {
  return link === ALLOWED_PREFIX || link.startsWith(`${ALLOWED_PREFIX}/`) || link.startsWith(`${ALLOWED_PREFIX}?`) || link.startsWith(`${ALLOWED_PREFIX}#`);
}

/** Rulebook 8.12.4: every link must start with https://naampata.com. Returns the first offending link. */
export function findForeignLink(text: string): string | null {
  const links = text.match(URL_PATTERN) ?? [];
  return links.find((l) => !isAllowedLink(l)) ?? null;
}

export const SUBJECT_MAX = 100;
export const BODY_MAX = 5000;

export const newsEmailSchema = z
  .object({
    subject: z.string().trim().min(1, "Add a subject").max(SUBJECT_MAX),
    body: z.string().trim().min(1, "Add the text").max(BODY_MAX),
    audienceKind: z.enum(["all", "countries", "owners", "others"], { error: "Choose who gets it" }),
    countries: z.array(z.string()),
  })
  .superRefine((v, ctx) => {
    if (findForeignLink(v.body)) ctx.addIssue({ code: "custom", path: ["body"], message: "Links may only go to naampata.com" });
    if (v.audienceKind === "countries" && v.countries.length === 0) ctx.addIssue({ code: "custom", path: ["countries"], message: "Choose who gets it" });
  });

export type NewsEmailForm = z.infer<typeof newsEmailSchema>;
