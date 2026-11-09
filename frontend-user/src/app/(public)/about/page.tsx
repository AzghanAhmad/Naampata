import { StaticPage } from "@/components/layout/static-page";
import { ButtonLink } from "@/components/ui";

export const metadata = { title: "About", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return (
    <StaticPage title="About NAAMPATA" description="A local business directory for everyone, everywhere.">
      <p>NAAMPATA helps people find nearby businesses, contact them directly, review them, and post requests for work. Businesses list themselves, reach people searching nearby, and post offers, events, auctions and business opportunities.</p>
      <p>Consumers never pay. Businesses can list for free; a Paid Plan adds more room on the listing.</p>
      {/* TODO(spec): final About copy is not in the supplied documents. */}
      <div className="flex flex-wrap gap-2 pt-2">
        <ButtonLink href="/search?q=">Start searching</ButtonLink>
        <ButtonLink href="/business" variant="outline">List your business</ButtonLink>
      </div>
    </StaticPage>
  );
}
