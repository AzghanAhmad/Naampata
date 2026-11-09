import { env } from "@/config/env";

/** Site-wide maintenance or incident line. Empty message renders nothing. TODO(spec): drive from an admin-set status flag once the API exists. */
export function SiteStatusBanner() {
  if (!env.statusMessage) return null;
  return (
    <div role="status" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      {env.statusMessage}
    </div>
  );
}
