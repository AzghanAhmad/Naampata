import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { ContactForm } from "@/features/support/contact-form";
import { Reveal } from "@/components/ui";
import { SUPPORT, telHref } from "@/constants/site";

export const metadata = { title: "Contact Us", description: "Contact the NAAMPATA team by email or phone for help with your account or listing.", alternates: { canonical: "/contact" } };

// Every detail comes from constants/site.ts (NEXT_PUBLIC_SUPPORT_*); a row with no value is not shown.
const CARDS = [
  SUPPORT.email && { icon: <Mail className="h-5 w-5" />, title: "Email Us", lines: [SUPPORT.email, "We reply by email"], href: `mailto:${SUPPORT.email}` },
  SUPPORT.phone && { icon: <Phone className="h-5 w-5" />, title: "Call Us", lines: [SUPPORT.phone], href: telHref(SUPPORT.phone) },
  SUPPORT.address.length > 0 && { icon: <MapPin className="h-5 w-5" />, title: "Our Office", lines: SUPPORT.address },
  SUPPORT.hours && { icon: <Clock className="h-5 w-5" />, title: "Support Hours", lines: [SUPPORT.hours] },
].filter(Boolean) as { icon: React.ReactNode; title: string; lines: string[]; href?: string }[];

// TODO(spec): the published FAQ answers are not in the page source; these describe how this app works.
const FAQS = [
  { q: "How do I sign up my business on naampata?", a: "Create a free account, verify your email, then choose “List your business” and follow the steps. Listing is free." },
  { q: "How long does it take to review a listing?", a: "Listings are checked automatically before they go live. If a check needs a person to look, you will see the status and reason in your dashboard." },
  { q: "Can I update my business information?", a: "Yes. Open your business dashboard, then Listing, and edit any step. Your current details stay public until the new ones pass the check." },
  { q: "How do I report incorrect information?", a: "Open the business page and use the flag button to report it, or send us a message with the form above." },
];

export default function ContactPage() {
  return (
    <>
      <section className="bg-navy-900 text-white">
        <div className="container-page pt-20 pb-28 sm:pt-24">
          <p className="animate-rise text-xs font-bold tracking-[0.2em] text-brand-500 uppercase">Get in Touch</p>
          <h1 className="animate-rise rise-delay-1 mt-4 max-w-3xl text-5xl leading-[0.95] font-black tracking-tighter sm:text-7xl">
            We&apos;d Love to <span className="text-brand-500">Hear from You</span>
          </h1>
          <p className="animate-rise rise-delay-2 mt-6 max-w-xl text-lg text-slate-300">Have a question, feedback, or need help with your listing? Our team is just a message away.</p>
        </div>
      </section>

      <section className="container-page -mt-12">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CARDS.map((c, i) => (
            <Reveal key={c.title} as="li" delay={i * 80} className="hover-pop rounded-[28px] border border-line bg-surface p-6 shadow-raised">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">{c.icon}</span>
              <h2 className="mt-4 font-bold text-ink">{c.title}</h2>
              {c.lines.map((l, k) =>
                k === 0 && c.href ? (
                  <a key={l} href={c.href} className="mt-1 block font-medium text-navy-900 hover:text-brand-600">{l}</a>
                ) : (
                  <p key={l} className={k === 0 ? "mt-1 font-medium text-navy-900" : "text-sm text-muted"}>{l}</p>
                ),
              )}
            </Reveal>
          ))}
        </ul>
      </section>

      <section className="container-page grid gap-10 py-20 lg:grid-cols-[1fr_1.2fr]">
        <Reveal>
          <h2 className="text-4xl font-black tracking-tighter text-navy-900">Send Us a <span className="text-brand-500">Message</span></h2>
          <p className="mt-4 text-lg text-muted">Fill in the form and our team will reply by email.</p>
          {SUPPORT.address.length > 0 && (
            <p className="mt-8 flex items-start gap-3 text-muted">
              <MapPin className="mt-1 h-5 w-5 shrink-0 text-brand-500" />
              <span>{SUPPORT.address.map((l, i) => <span key={l}>{i > 0 && <br />}{l}</span>)}</span>
            </p>
          )}
        </Reveal>
        <ContactForm />
      </section>

      <section className="bg-navy-50/60 py-20">
        <div className="container-page max-w-3xl">
          <Reveal>
            <h2 className="text-3xl font-black tracking-tighter text-navy-900">Frequently Asked <span className="text-brand-500">Questions</span></h2>
            <div className="mt-8 divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface shadow-card">
              {FAQS.map((f) => (
                <details key={f.q} className="group px-6 py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink marker:hidden">
                    {f.q}
                    <span className="text-xl text-brand-500 transition-transform group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="mt-3 leading-7 text-muted">{f.a}</p>
                </details>
              ))}
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
