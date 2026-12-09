import { Compass, Heart, MessageSquare, ShieldCheck, Sparkles, Star, Tag } from "lucide-react";
import { ButtonLink, Reveal } from "@/components/ui";

export const metadata = { title: "About Us", description: "NAAMPATA helps people find local businesses and helps businesses get found.", alternates: { canonical: "/about" } };

// Copy as supplied by the client for naampata.com/about.
const MISSION_POINTS = [
  { icon: <Compass className="h-5 w-5" />, label: "Precision Discovery" },
  { icon: <Star className="h-5 w-5" />, label: "Customer Reviews" },
  { icon: <MessageSquare className="h-5 w-5" />, label: "Chat in One Tap" },
  { icon: <Tag className="h-5 w-5" />, label: "Free Plan" },
];

const VALUES = [
  { icon: <ShieldCheck className="h-6 w-6" />, title: "Money Never Buys Rank in Search Results.", text: "Ranked by rules, not by money. No business can pay to move up in search. Paying gives you more ways to be found, never a higher place." },
  { icon: <Sparkles className="h-6 w-6" />, title: "Relentless Innovation", text: "From chat to Requests, where people post what they need and local businesses reply, we keep building tools that bring customers and businesses together." },
  { icon: <Heart className="h-6 w-6" />, title: "Every Business Gets a Chance.", text: "A one-person shop or a growing company, every business on NAAMPATA can be found, contacted and chosen on equal terms." },
];

const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs font-bold tracking-[0.2em] text-brand-500 uppercase">{children}</p>
);

export default function AboutPage() {
  return (
    <>
      <section className="bg-navy-900 text-white">
        <div className="container-page py-20 sm:py-28">
          <div className="animate-rise"><Eyebrow>Our Genesis</Eyebrow></div>
          <h1 className="animate-rise rise-delay-1 mt-4 text-5xl leading-[0.95] font-black tracking-tighter sm:text-7xl">
            Empowering<br /><span className="text-brand-500">Local Greatness.</span>
          </h1>
          <p className="animate-rise rise-delay-2 mt-8 max-w-2xl text-lg text-slate-300">
            Your neighbourhood, one search away — Every neighbourhood has hidden gems. NAAMPATA helps people find them, and helps them grow.
          </p>
        </div>
      </section>

      <section className="container-page py-20">
        <Reveal className="mx-auto max-w-4xl rounded-[40px] bg-navy-50 p-8 sm:p-14">
          <h2 className="text-3xl font-black tracking-tighter text-navy-900 sm:text-4xl">The <span className="text-brand-500">Vision</span> behind the platform.</h2>
          <blockquote className="mt-6 text-xl leading-8 font-medium text-ink sm:text-2xl sm:leading-9">
            &ldquo;Making local businesses as easy to find as they are great to experience is our singular focus.&rdquo;
          </blockquote>
          <div className="mt-8 flex items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white">HH</span>
            <div>
              <p className="font-bold text-ink">Hassan Humayun</p>
              <p className="text-sm text-muted">Founder, NAAMPATA</p>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="container-page pb-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <Reveal>
            <Eyebrow>Our Mission</Eyebrow>
            <h2 className="mt-3 text-4xl font-black tracking-tighter text-navy-900 sm:text-5xl">Empowering Local <span className="text-brand-500">Economies.</span></h2>
            <p className="mt-6 text-lg leading-8 text-muted">
              We give local businesses a powerful digital presence — complete with rich profiles, customer reviews, chat, offers and events — so when someone nearby searches for what you sell, they find you, and they can call, message or visit in one tap.
            </p>
          </Reveal>
          <ul className="grid gap-3 sm:grid-cols-2">
            {MISSION_POINTS.map((p, i) => (
              <Reveal key={p.label} as="li" delay={i * 90} className="hover-pop flex items-center gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">{p.icon}</span>
                <span className="font-bold text-ink">{p.label}</span>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-navy-50/60 py-20">
        <div className="container-page">
          <Reveal className="max-w-xl">
            <Eyebrow>Principles</Eyebrow>
            <h2 className="mt-3 text-4xl font-black tracking-tighter text-navy-900 sm:text-5xl">Core <span className="text-brand-500">Values.</span></h2>
          </Reveal>
          <ul className="mt-10 grid gap-4 sm:grid-cols-3">
            {VALUES.map((v, i) => (
              <Reveal key={v.title} as="li" delay={i * 90} className="hover-pop rounded-[32px] border border-line bg-surface p-7 shadow-card">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-900 text-white">{v.icon}</span>
                <h3 className="mt-5 text-xl font-bold text-ink">{v.title}</h3>
                <p className="mt-2 leading-7 text-muted">{v.text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page py-20">
        <Reveal className="rounded-[48px] bg-navy-900 px-6 py-16 text-center text-white sm:px-12">
          <h2 className="text-4xl font-black tracking-tighter sm:text-6xl">Get listed. Get found. <span className="text-brand-500">Get growing.</span></h2>
          <p className="mx-auto mt-5 max-w-xl text-lg text-slate-300">Your customers are searching. Be there. Listing is free.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="/account/business/new" size="lg">List My Business</ButtonLink>
            <ButtonLink href="/contact" size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">Contact Us</ButtonLink>
          </div>
        </Reveal>
      </section>

      <p className="container-page pb-10 text-center text-xs text-slate-500">NAAMPATA is run by NAAMPATA (SMC-PRIVATE) LIMITED, a company registered in Pakistan.</p>
    </>
  );
}
