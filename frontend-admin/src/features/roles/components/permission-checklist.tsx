"use client";

import { Checkbox } from "@/components/ui";
import { CUSTOM_ROLE_PERMISSIONS, PERMISSION_GROUPS } from "@/constants/permissions";
import type { PermissionKey } from "@/types/permission";

/** Grouped master list (AP 6.2). The CSAM key is never offered (AP 2.3). */
export function PermissionChecklist({ value, onChange, disabled }: { value: PermissionKey[]; onChange?: (keys: PermissionKey[]) => void; disabled?: boolean }) {
  const toggle = (k: PermissionKey, on: boolean) => onChange?.(on ? [...value, k] : value.filter((x) => x !== k));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {PERMISSION_GROUPS.map((g) => {
        const perms = CUSTOM_ROLE_PERMISSIONS.filter((p) => p.group === g.id);
        if (perms.length === 0) return null;
        const all = perms.every((p) => value.includes(p.key));
        return (
          <fieldset key={g.id} className="rounded-xl border border-line p-4">
            <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-semibold">
              {g.label}
              {!disabled && (
                <button
                  type="button"
                  className="text-xs font-medium text-navy-700 hover:text-brand-700"
                  onClick={() => onChange?.(all ? value.filter((k) => !perms.some((p) => p.key === k)) : Array.from(new Set([...value, ...perms.map((p) => p.key)])))}
                >
                  {all ? "Clear group" : "Tick group"}
                </button>
              )}
            </legend>
            <div className="mt-2 space-y-2.5">
              {perms.map((p) => (
                <Checkbox
                  key={p.key}
                  id={`perm-${p.key}`}
                  disabled={disabled}
                  checked={value.includes(p.key)}
                  onChange={(e) => toggle(p.key, e.target.checked)}
                  label={p.label}
                  description={`${p.key} · ${p.specRef}${p.logged ? " · logged" : ""}`}
                />
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
