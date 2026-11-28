import { z } from "zod";

export const addAdminSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's name").max(100),
  email: z.string().trim().email("Enter a valid work email").max(254),
  roleIds: z.array(z.string()).min(1, "Choose at least one role"),
});
export type AddAdminForm = z.infer<typeof addAdminSchema>;
