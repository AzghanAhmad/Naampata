import { z } from "zod";
import { ROLE_NAME_MAX } from "@/constants/roles";
import { CUSTOM_ROLE_PERMISSIONS } from "@/constants/permissions";
import { PERMISSION_KEYS } from "@/types/permission";

const allowed = new Set<string>(CUSTOM_ROLE_PERMISSIONS.map((p) => p.key));

/** AP 4.12: name max 40 characters and unique; permissions only from the master list, never the CSAM key. */
export function roleSchema(takenNames: string[]) {
  const taken = new Set(takenNames.map((n) => n.toLowerCase()));
  return z.object({
    name: z
      .string()
      .trim()
      .min(1, "Name the role")
      .max(ROLE_NAME_MAX)
      .refine((n) => !taken.has(n.toLowerCase()), "A role with this name already exists"),
    description: z.string().trim().max(200),
    permissions: z
      .array(z.enum(PERMISSION_KEYS))
      .min(1, "Tick at least one permission")
      .refine((keys) => keys.every((k) => allowed.has(k)), "This permission cannot be part of a custom role"),
  });
}

export type RoleForm = z.infer<ReturnType<typeof roleSchema>>;
