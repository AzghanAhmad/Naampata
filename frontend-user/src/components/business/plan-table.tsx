import { Check } from "lucide-react";
import type { PlanFeatureRow } from "@/types/plan";

/** Feature rows served by the plan API (kept for screens that list per-feature limits). */
export function PlanTable({ rows }: { rows: PlanFeatureRow[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <table className="w-full text-sm">
        <caption className="sr-only">Free plan compared with Paid Plan</caption>
        <thead className="bg-canvas text-left">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium text-muted">Feature</th>
            <th scope="col" className="px-4 py-3 font-semibold">Free</th>
            <th scope="col" className="bg-navy-900 px-4 py-3 font-semibold text-white">Paid Plan</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.feature}>
              <th scope="row" className="px-4 py-3 text-left font-medium">{r.feature}</th>
              <td className="px-4 py-3 text-muted">{r.free}</td>
              <td className="bg-navy-50/50 px-4 py-3"><span className="inline-flex items-center gap-1.5"><Check className="h-4 w-4 text-success" aria-hidden />{r.paid}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** BL 6.4: the Free vs Paid list shown to businesses on the Plans screen, word for word. */
const FREE = [
  "1 category",
  "Any service area (city, region, country or worldwide)",
  "Call, Email, WhatsApp, SMS and chat, 1 phone number and 1 WhatsApp number",
  "3 gallery photos",
  "5 products",
  "1 link (your website)",
  "Price range, facilities, opening hours",
  "See customer requests (summary only)",
  "Post up to 3 requests a day",
];
const PAID = [
  "Up to 4 categories",
  "Up to 5 named phone numbers, besides the primary",
  "Up to 200 gallery photos",
  "Named albums",
  "25 products",
  "Up to 10 links",
  "Up to 10 FAQs",
  "Read customer requests in full, and reply",
  "Post up to 10 requests a day",
];
const EXTRA = [
  "Offers, Events, Auctions and Business Opportunities",
  "You pay only for the days each one is shown. This is not part of the plan price",
  "Up to 180 days at a time",
];

function List({ items }: { items: string[] }) {
  return (
    <ul className="mt-2 space-y-1.5 text-sm">
      {items.map((i) => (
        <li key={i} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />{i}</li>
      ))}
    </ul>
  );
}

export function PlanComparison() {
  return (
    <div className="space-y-4">
      <p className="text-meta">Every account holds one listing, Free or Paid.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <h3 className="text-card-title">Free — your listing gets:</h3>
          <List items={FREE} />
        </div>
        <div className="rounded-2xl border-2 border-navy-900 bg-surface p-5">
          <h3 className="text-card-title">Paid — everything in Free, plus:</h3>
          <List items={PAID} />
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-canvas p-5">
        <h3 className="text-card-title">Extra, bought separately (Free and Paid):</h3>
        <List items={EXTRA} />
      </div>
    </div>
  );
}
