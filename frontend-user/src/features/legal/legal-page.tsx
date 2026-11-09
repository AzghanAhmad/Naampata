import type { Metadata } from "next";
import Link from "next/link";
import { StaticPage } from "@/components/layout/static-page";
import { Notice } from "@/components/ui";
import { LEGAL_ENTITY, LEGAL_PAGES, SITE_COOKIES, type LegalSlug } from "@/constants/legal";
import { formatDate } from "@/lib/format";

function page(slug: LegalSlug) {
  return LEGAL_PAGES.find((p) => p.slug === slug)!;
}

export function legalMetadata(slug: LegalSlug): Metadata {
  const p = page(slug);
  return { title: p.title, description: `${p.title} for NAAMPATA.`, alternates: { canonical: `/${slug}` } };
}

/** Legal pages: plain HTML at fixed URLs, version + last-changed date, entity and contact, English governs (PRD-02 4.3). */
export function LegalPage({ slug, children }: { slug: LegalSlug; children?: React.ReactNode }) {
  const p = page(slug);
  return (
    <StaticPage title={p.title} meta={`Version ${p.version} · Last changed ${p.changedOn ? formatDate(p.changedOn) : "—"}`}>
      {/* TODO(spec): lawyer-supplied text replaces the section bodies; headings follow PRD-02 4.2. */}
      <Notice tone="info" title="Draft wording">
        The final wording of this page is being prepared. This page keeps its address permanently.
      </Notice>
      {(p.sections as readonly { heading: string; lines?: readonly string[] }[]).map((s) => (
        <section key={s.heading}>
          <h2>{s.heading}</h2>
          {s.lines?.map((l) => <p key={l} className="mt-2">{l}</p>)}
        </section>
      ))}
      {children}
      <p className="text-caption">
        Published by {LEGAL_ENTITY.name}. Questions:{" "}
        <Link href={LEGAL_ENTITY.contactHref} className="font-medium text-brand-600 hover:underline">Contact us</Link>. The English text is the legal wording that governs, in every country.
      </p>
    </StaticPage>
  );
}

/** Refund Policy body (PRD-02 4.4): the stores handle every refund. */
export function RefundBody() {
  return (
    <>
      <h2>Who handles refunds</h2>
      <p>All buying happens in the NAAMPATA app through Apple or Google. Apple and Google handle every refund. NAAMPATA cannot issue one.</p>
      <ul>
        <li><a href="https://support.apple.com/en-us/118223" rel="noopener noreferrer" className="font-medium text-brand-600 hover:underline">Apple: request a refund</a></li>
        <li><a href="https://support.google.com/googleplay/answer/2479637" rel="noopener noreferrer" className="font-medium text-brand-600 hover:underline">Google Play: refund policy</a></li>
      </ul>
      <h2>What is not refundable</h2>
      <p>Paid days are not returned when an item is cancelled, ended or deleted, when the listing or account is deleted, or when the item reaches its end time.</p>
    </>
  );
}

/** Cookie Policy body: rendered from what the site really sets, never typed by hand (PRD-02 4.5). */
export function CookieList() {
  return (
    <>
      <h2>Cookies we set</h2>
      <ul>
        {SITE_COOKIES.map((c) => (
          <li key={c.name}><strong>{c.name}</strong>: {c.purpose} Lasts: {c.lasts}.</li>
        ))}
      </ul>
    </>
  );
}
