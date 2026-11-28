import { z } from "zod";
import { ROLE_NAME_MAX } from "@/constants/roles";
import { isNeverInCustomRole } from "@/constants/permissions";

/** AP 4.12: name max 40 characters and unique; permissions only from the master list, never the CSAM key. The API checks the same. */
export function roleSchema(takenNames: string[]) {
  const taken = new Set(takenNames.map((n) => n.toLowerCase()));
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, "Name the role (at least 2 characters)")
      .max(ROLE_NAME_MAX)
      .refine((n) => !taken.has(n.toLowerCase()), "A role with this name already exists"),
    description: z.string().trim().max(300),
    permissions: z
      .array(z.string())
      .min(1, "Tick at least one permission")
      .refine((keys) => keys.every((k) => !isNeverInCustomRole(k)), "This permission cannot be part of a custom role"),
  });
}

export type RoleForm = z.infer<ReturnType<typeof roleSchema>>;
