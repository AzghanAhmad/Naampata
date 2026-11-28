"use client";

import { Checkbox, ErrorState, Skeleton } from "@/components/ui";
import { isNeverInCustomRole, permissionGroupLabel } from "@/constants/permissions";
import { errorMessage } from "@/lib/api-client";
import { usePermissionCatalogue } from "@/features/people/hooks/use-people";

/**
 * Grouped master list, fetched from GET /permissions (AP 6.2), so the screen can never offer a key the API does not know.
 * The CSAM key is never offered for a custom role (AP 2.3); a built-in role that holds it shows it ticked and disabled.
 */
export function PermissionChecklist({ value, onChange, disabled }: { value: string[]; onChange?: (keys: string[]) => void; disabled?: boolean }) {
  const catalogue = usePermissionCatalogue();
  if (catalogue.isPending) return <div className="grid gap-4 lg:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>;
  if (catalogue.isError) return <ErrorState description={errorMessage(catalogue.error)} onRetry={() => catalogue.refetch()} />;

  const toggle = (k: string, on: boolean) => onChange?.(on ? [...value, k] : value.filter((x) => x !== k));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {catalogue.data.map((g) => {
        const perms = disabled ? g.permissions : g.permissions.filter((p) => !isNeverInCustomRole(p.key));
        if (perms.length === 0) return null;
        const all = perms.every((p) => value.includes(p.key));
        return (
          <fieldset key={g.group} className="rounded-xl border border-line p-4">
            <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-semibold">
              {permissionGroupLabel(g.group)}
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
                  label={p.description}
                  description={p.key}
                />
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
