import type { Metadata } from "next";
import Link from "next/link";
import { StaticPage } from "@/components/layout/static-page";
import { ButtonLink } from "@/components/ui";
import { affiliateService } from "@/services/affiliate.service";
import { PAYOUT_WORDING, PRICE_TIER_PHRASE } from "@/constants/affiliate";

export const metadata: Metadata = {
  title: "Earn with NAAMPATA",
  description: "Share your link. When a business you referred buys the Paid Plan, you are paid by bank transfer.",
  alternates: { canonical: "/affiliate" },
};

const pkr = (n: number) => `PKR ${n.toLocaleString("en-US")}`;

// AF 4.4. No plan prices and no promises of income.
export default async function AffiliatePage() {
  const s = await affiliateService.settings();
  return (
    <StaticPage title="Earn with NAAMPATA" description="Tell businesses you know about NAAMPATA and get paid when they buy the Paid Plan.">
      <section>
        <h2>What it is</h2>
        <p>Share your personal link. When a business signs up through it and buys the Paid Plan for the first time, you earn a fixed amount. You are paid once for each business you refer.</p>
      </section>

      <section>
        <h2>How you earn</h2>
        <ul>
          <li>{pkr(s.amountPk)} when the business {PRICE_TIER_PHRASE.PK}.</li>
          <li>{pkr(s.amountWorld)} when the business {PRICE_TIER_PHRASE.OTHER}.</li>
        </ul>
        <p className="mt-2">Monthly and yearly plans earn the same. Renewals and later purchases by the same business earn nothing more.</p>
      </section>

      <section>
        <h2>When you are paid</h2>
        <p>Google Play payments become payable after {s.holdGoogleDays} days and Apple App Store payments after {s.holdAppleDays} days. {PAYOUT_WORDING}</p>
        <p className="mt-2">Payouts are sent by bank transfer once your payable total reaches {pkr(s.payoutMin)}, before tax. A smaller total waits for the next month.</p>
      </section>

      <section>
        <h2>Who can join</h2>
        <p>You need a verified email, a WhatsApp number (any country code), a Pakistani CNIC number and a Pakistani IBAN, and you must be 18 or older. Consumers and business owners can both join.</p>
      </section>

      <section>
        <h2>What counts</h2>
        <p>When someone taps your link, we remember that you sent them. This works when they sign up on the website, and when they install the app from Google Play through your link. After that, they can pay on Android or iPhone and you are paid either way.</p>
        <p className="mt-2">One thing to know about iPhone: the Apple App Store does not let us remember who sent a person. If a business taps your link, goes to the App Store, installs NAAMPATA and signs up inside the app without signing up on the website first, we cannot connect that business to you and you are not paid for it. Ask your business to sign up on the website first, through your link. After that, they can install the app on any phone.</p>
        <p className="mt-2">A visitor who refuses cookies on the website is not counted.</p>
      </section>

      <section>
        <p>Read the full <Link href="/affiliate-policy" className="underline">Affiliate Commission Policy</Link> before you join.</p>
        <div className="mt-4"><ButtonLink href="/account/affiliate" size="lg">Join</ButtonLink></div>
        <p className="mt-2 text-caption">If you are signed out, you will be asked to sign in first.</p>
      </section>
    </StaticPage>
  );
}
