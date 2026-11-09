"use client";

import { Checkbox } from "@/components/ui";
import type { Role } from "@/types/role";

export function RolePicker({ roles, value, onChange, idPrefix }: { roles: Role[]; value: string[]; onChange: (ids: string[]) => void; idPrefix: string }) {
  return (
    <fieldset className="space-y-2.5">
      <legend className="sr-only">Roles</legend>
      {roles
        .filter((r) => r.state === "active")
        .map((r) => (
          <Checkbox
            key={r.id}
            id={`${idPrefix}-${r.id}`}
            label={<>{r.name} {r.builtIn && <span className="text-caption">· built-in</span>}</>}
            description={r.description}
            checked={value.includes(r.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, r.id] : value.filter((x) => x !== r.id))}
          />
        ))}
    </fieldset>
  );
}
