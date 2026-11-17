"use client";

import { Copy } from "lucide-react";
import { Button, Card, CardBody, toast } from "@/components/ui";
import { PAYOUT_WORDING, type AffiliateSettings } from "@/constants/affiliate";

const pkr = (n: number) => `PKR ${n.toLocaleString("en-US")}`;

/** AF 4.2: the link in full; Copy puts the link and nothing else on the clipboard (AF7). */
export function LinkCard({ link, settings, disabled }: { link: string; settings: AffiliateSettings; disabled?: boolean }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied.");
    } catch {
      toast.error("Could not copy", "Select the link and copy it by hand.");
    }
  };
  return (
    <Card>
      <CardBody className="space-y-4">
        <div>
          <p className="text-label">Your link</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-xl border border-line bg-canvas px-3 py-2 text-sm">{link}</code>
            <Button onClick={copy} disabled={disabled}><Copy className="h-4 w-4" /> Copy</Button>
          </div>
        </div>
        <HowYouEarn settings={settings} />
      </CardBody>
    </Card>
  );
}

/** AF 4.2.1. Amounts and days come from settings. */
export function HowYouEarn({ settings: s }: { settings: AffiliateSettings }) {
  return (
    <div className="space-y-3 text-sm leading-6 text-ink/90">
      <div>
        <h3 className="text-card-title">How you earn</h3>
        <p>You are paid {pkr(s.amountPk)} for each business that signs up through your link and buys the Paid Plan at the Pakistan price, and {pkr(s.amountWorld)} when it buys at any other price. You are paid once for each business you refer.</p>
      </div>
      <div>
        <h3 className="text-card-title">When you are paid</h3>
        <p>Google Play payments become payable after {s.holdGoogleDays} days and Apple App Store payments after {s.holdAppleDays} days. {PAYOUT_WORDING} Payouts start once your payable total reaches {pkr(s.payoutMin)}, before tax.</p>
      </div>
      <div>
        <h3 className="text-card-title">What counts</h3>
        <p>When someone taps your link, we remember that you sent them. This works when they sign up on the website, and when they install the app from Google Play through your link. After that, they can pay on Android or iPhone, and you are paid either way.</p>
      </div>
      <div>
        <h3 className="text-card-title">One thing to know about iPhone</h3>
        <p>The Apple App Store does not let us remember who sent a person. So if a business taps your link, goes to the App Store, installs NAAMPATA, and signs up inside the app without signing up on the website first, we cannot connect that business to you, and you are not paid for it. To be safe, ask your business to sign up on the website first, through your link. After that, they can install the app on any phone.</p>
      </div>
    </div>
  );
}
