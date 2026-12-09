import { ArrowDown, ArrowRight, MapPin, MessageCircle, Search, Tag } from "lucide-react";
import { ButtonLink } from "@/components/ui";

function Dot() {
  return <span className="inline-block h-2 w-2 rounded-full bg-success" aria-hidden />;
}

/** The right side: four tiles that show what people do here. Decorative sample content, hidden from assistive tech. */
function FeatureBento() {
  return (
    <div className="grid h-[min(520px,64vh)] min-h-[400px] w-full grid-cols-2 gap-4" aria-hidden>
      <div className="flex flex-col gap-4">
        <div className="animate-float relative flex flex-[1.25] flex-col justify-between overflow-hidden rounded-[28px] bg-gradient-to-br from-navy-700 to-navy-900 p-5 text-white shadow-overlay">
          <Search className="absolute -right-4 -bottom-4 h-32 w-32 text-white/10" />
          <div>
            <p className="text-xs font-bold tracking-widest text-brand-500 uppercase">Find</p>
            <p className="mt-1.5 text-xl leading-tight font-black tracking-tight">Search by name, service or product</p>
          </div>
          <div className="relative flex flex-wrap gap-2">
            {["Bakeries", "Dentists", "Plumbers"].map((c) => (
              <span key={c} className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold">{c}</span>
            ))}
          </div>
        </div>
        <div className="animate-float relative flex flex-1 flex-col justify-between overflow-hidden rounded-[28px] bg-gradient-to-br from-brand-500 to-brand-600 p-5 text-white shadow-overlay" style={{ animationDelay: "1.4s" }}>
          <Tag className="absolute -right-3 -bottom-3 h-28 w-28 text-white/15" />
          <p className="text-xs font-bold tracking-widest text-white/80 uppercase">Offer</p>
          <div>
            <p className="text-3xl font-black tracking-tighter">20% off</p>
            <p className="text-sm font-medium text-white/90">Birthday cakes this week</p>
            <p className="mt-2 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">Ends Sunday</p>
          </div>
        </div>
      </div>

      <div className="flex translate-y-6 flex-col gap-4">
        <div className="animate-float flex flex-[1.2] flex-col justify-center gap-2.5 rounded-[28px] bg-navy-50 p-5 shadow-overlay" style={{ animationDelay: "2.1s" }}>
          <p className="flex items-center gap-1.5 text-xs font-bold tracking-widest text-navy-700 uppercase"><MessageCircle className="h-3.5 w-3.5" />Chat</p>
          <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-white px-3.5 py-2.5 text-sm shadow-card">Are you open on Saturday?</p>
          <p className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-navy-900 px-3.5 py-2.5 text-sm text-white">Yes! 8 AM to 11 PM. See you then.</p>
        </div>
      </div>
    </div>
  );
}

/** Split intro sized to the first screen on large displays: message on the left, a feature preview on the right. */
export function IntroHero() {
  return (
    <section
      className="relative overflow-hidden lg:flex lg:min-h-[calc(100dvh-4rem)] lg:items-center"
      style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgb(17 45 78 / 0.07) 1px, transparent 0), linear-gradient(to bottom right, var(--color-brand-50), #fff 55%, var(--color-navy-50))", backgroundSize: "28px 28px, auto" }}
    >
      <div className="container-page grid w-full items-center gap-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:py-8">
        <div>
          <p className="animate-rise flex items-center gap-3 text-xs font-bold tracking-[0.18em] text-brand-600 uppercase">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand-100 bg-white"><MapPin className="h-4 w-4" /></span>
            Local businesses, made easier
          </p>
          <h1 className="animate-rise rise-delay-1 mt-5 text-5xl leading-[0.95] font-black tracking-tighter text-ink lg:text-[clamp(2.5rem,calc(2rem+5.4vh),4.75rem)]">
            A better way to <em className="font-serif font-medium text-brand-600 italic">find local</em> businesses.
          </h1>
          <p className="animate-rise rise-delay-2 mt-5 max-w-lg text-base leading-7 text-muted lg:text-lg lg:leading-8">
            Bring your neighbourhood into focus. naampata connects the people, places and details behind every local business, from the first search to the first hello.
          </p>
          <div className="animate-rise rise-delay-3 mt-7 flex flex-wrap items-center gap-6">
            <ButtonLink href="/search" size="lg" className="rounded-2xl px-7 shadow-raised">
              Explore businesses <ArrowRight className="h-4 w-4" />
            </ButtonLink>
            <a href="#explore" className="inline-flex items-center gap-2 font-semibold text-ink hover:text-brand-600">
              Meet the platform <ArrowDown className="h-4 w-4" />
            </a>
          </div>
          <div className="animate-rise rise-delay-3 mt-8 flex items-center gap-5">
            <div>
              <p className="text-sm font-semibold text-ink">One community, in sync</p>
              <p className="text-sm text-muted">From search to the first hello</p>
            </div>
            <span className="hidden h-8 w-px bg-line sm:block" />
            <p className="hidden items-center gap-2 text-sm text-muted sm:flex"><Dot /> Live local network</p>
          </div>
        </div>

        <div className="animate-rise rise-delay-2">
          <FeatureBento />
        </div>
      </div>
    </section>
  );
}
