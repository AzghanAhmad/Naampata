import { StaticPage } from "@/components/layout/static-page";

export const metadata = { title: "How it works", description: "Search a place, compare local businesses, then contact them directly. See how NAAMPATA works for customers and businesses.", alternates: { canonical: "/how-it-works" } };

// PRD-02 2.2: three short steps for people, three for businesses.
const PEOPLE = [
  { title: "Search", body: "Pick a place, then search by name, service or product." },
  { title: "Compare", body: "Read reviews, hours and distance on each result." },
  { title: "Contact", body: "Call, message or chat with the business directly." },
];
const BUSINESS = [
  { title: "List", body: "Create a free listing in a few steps." },
  { title: "Post", body: "Add offers, events, auctions and opportunities." },
  { title: "Grow", body: "Get found by people searching nearby. Plans are bought in the app." },
];

function Steps({ heading, steps }: { heading: string; steps: typeof PEOPLE }) {
  return (
    <section>
      <h2>{heading}</h2>
      <ol className="mt-2 list-decimal space-y-2 pl-5">
        {steps.map((st) => <li key={st.title}><strong>{st.title}.</strong> {st.body}</li>)}
      </ol>
    </section>
  );
}

export default function HowItWorksPage() {
  return (
    <StaticPage title="How it works">
      {/* TODO(spec): final copy for this page is owned by PRD-02 and not yet supplied. */}
      <Steps heading="For people" steps={PEOPLE} />
      <Steps heading="For businesses" steps={BUSINESS} />
    </StaticPage>
  );
}
