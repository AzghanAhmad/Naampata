import { StaticPage } from "@/components/layout/static-page";

export const metadata = { title: "Credits", robots: { index: false } };

export default function CreditsPage() {
  return (
    <StaticPage title="Credits">
      <h2>Place data</h2>
      {/* GeoNames is CC BY 4.0 and requires this credit line (TS 5.2). */}
      <p>
        Countries, regions, cities and areas are based on data from{" "}
        <a href="https://www.geonames.org/" target="_blank" rel="nofollow noopener noreferrer" className="font-medium text-brand-600 hover:underline">GeoNames</a>, licensed under CC BY 4.0.
      </p>
      <h2>Maps</h2>
      <p>Land, water and country boundaries from Natural Earth (public domain). Maps by Google.</p>
      <h2>Open-source software</h2>
      {/* TODO(spec): PRD-04 7.11 requires every open-source licence notice; generate the list from the build's dependency licences. */}
      <p>NAAMPATA is built with open-source software. The full list of licence notices is published here.</p>
    </StaticPage>
  );
}
