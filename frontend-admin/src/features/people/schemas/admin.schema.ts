import { z } from "zod";

export const addAdminSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's name").max(80),
  email: z
    .string()
    .trim()
    .email("Enter a valid work email")
    // TODO(spec): AP 3.5 says "work email" without naming the domain; @naampata.com assumed.
    .refine((v) => v.toLowerCase().endsWith("@naampata.com"), "Use a @naampata.com work email"),
  roleIds: z.array(z.string()).min(1, "Choose at least one role"),
});
export type AddAdminForm = z.infer<typeof addAdminSchema>;
