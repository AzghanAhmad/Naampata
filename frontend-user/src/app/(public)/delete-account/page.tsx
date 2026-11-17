import Link from "next/link";
import { StaticPage } from "@/components/layout/static-page";
import { PublicDeletionFlow } from "@/features/account/public-deletion-flow";

export const metadata = { title: "Delete your account", robots: { index: false } };

/**
 * Rulebook 11.10: always available, so someone who uninstalled the app can still ask for deletion.
 * Its URL is filed in the Google Play Data safety form (11.10.4). The timeline wording follows
 * Rulebook 11.2 and never promises "permanently deleted after 30 days" (11.2.2).
 * TODO(spec): the full deleted/retained wording belongs to the Deletion Logic specification and the
 * Privacy Policy (not supplied); the lists below follow the Rulebook 11.2 table only.
 */
export default function DeleteAccountPage() {
  return (
    <StaticPage title="Delete your NAAMPATA account" description="You can also do this from Settings in the app or on the web.">
      <h2>What happens</h2>
      <ul>
        <li>Straight away: your account is hidden and signed out everywhere, and your business listing and its items are hidden from the public.</li>
        <li>Your reviews stay, with your name removed. No refund is given for days already paid.</li>
        <li>For 30 days you can change your mind: sign in again (password and email code, or Google or Apple), tap Restore, and everything comes back. After 30 days it cannot be recovered.</li>
        <li>Within 60 days: your personal data is deleted from our live systems.</li>
        <li>Within 90 days: encrypted backups are overwritten on their own schedule.</li>
      </ul>
      <h2>What we keep</h2>
      <ul>
        <li>Financial, tax, audit, fraud and consent records, for as long as the law requires.</li>
      </ul>
      <h2>Subscriptions</h2>
      <p>Deleting your account does not cancel a subscription bought through the App Store or Google Play. Cancel it separately with Apple or Google.</p>
      <p>
        Prefer to keep a copy first? Sign in and use <Link href="/account/settings" className="font-medium text-brand-600 hover:underline">Download my data</Link> in Settings.
      </p>
      <h2>If deletion is held</h2>
      <p>Your deletion will finish once an open case or store dispute is settled. You can still sign in to get your account back while it is held, and the 30 days start when the hold clears.</p>
      <h2>Request deletion</h2>
      <p>We&apos;ll email a code to your account address to confirm it&apos;s you.</p>
      <PublicDeletionFlow />
    </StaticPage>
  );
}
