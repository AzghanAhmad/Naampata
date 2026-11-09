"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button, Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { KeyValues } from "@/components/admin/key-values";
import { WindowPicker } from "@/components/analytics/window-picker";
import { LineChart } from "@/components/analytics/charts";
import { Can } from "@/components/auth/can";
import { useReportDownload } from "@/features/analytics/hooks/use-analytics";
import { downloadCsv, formatDateTime, formatNumber, toCsv } from "@/lib/format";
import type { AnalyticsWindow } from "@/types/analytics";
import type { ListingAnalytics as Analytics } from "@/types/listing";
import { useListingAnalytics } from "../hooks/use-listings";
import { PeopleList } from "./people-list";

function Block({ n, title, description, action, children }: { n: number; title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-xs text-white">{n}</span>{title}</span>}
        description={description}
        action={action}
      />
      <CardBody>{children}</CardBody>
    </Card>
  );
}

const ITEM_COLUMNS = ["Item", "Type", "State", "Views", "Saves", "Shares", "Contacts", "Impressions", "Days bought", "Used", "Left"];

/**
 * AP 12.11: the owner's-numbers block and the item block download as CSV (Super Admin, once per hour,
 * logged). Files hold numbers and listing/item names only, never a person's details.
 */
function BlockDownload({ block, listingName, win, data }: { block: "owner" | "items"; listingName: string; win: AnalyticsWindow; data: Analytics }) {
  const download = useReportDownload(() => {
    if (block === "owner") downloadCsv(`naampata-listing-owner-numbers-${win}.csv`, toCsv(["Listing", "Measure", "Value"], data.ownerNumbers.map((r) => [listingName, r.label, r.value])));
    else downloadCsv(`naampata-listing-items-${win}.csv`, toCsv(ITEM_COLUMNS, data.items.map((i) => [i.title, i.type, i.state, i.views, i.saves, i.shares, i.contacts, i.impressions, i.daysBought, i.daysUsed, i.daysLeft])));
  });
  return (
    <Can permission="DOWNLOAD_REPORTS">
      <Button size="sm" variant="outline" loading={download.isPending} onClick={() => download.mutate({ report: `${listingName}: ${block === "owner" ? "owner's numbers" : "every item"}`, filters: { window: win } })}>
        <Download className="h-4 w-4" aria-hidden /> CSV
      </Button>
    </Can>
  );
}

/** AP 12.6: the listing Analytics tab, blocks 1–8 in order. */
export function ListingAnalytics({ listingId, listingName }: { listingId: string; listingName: string }) {
  const [win, setWin] = useState<AnalyticsWindow>("30d");
  const query = useListingAnalytics(listingId, win);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <WindowPicker value={win} onChange={setWin} />
        <p className="text-caption">Blocks 1–4 follow the window and carry charts. Block 5 is a nightly batch.</p>
      </div>
      <QueryBoundary query={query}>
        {(a) => (
          <div className="space-y-4">
            <Block n={1} title="The owner's numbers" description="Everything the owner sees (Rulebook 9.3.0)." action={<BlockDownload block="owner" listingName={listingName} win={win} data={a} />}>
              <div className="space-y-4">
                <KeyValues columns={3} rows={a.ownerNumbers} />
                <LineChart points={a.series} label="Views per day" />
              </div>
            </Block>
            <Block n={2} title="Admin extras" description="Day-by-day history, search words, where views came from, contacts by button, rates.">
              <div className="space-y-4">
                <LineChart points={a.series} label="Views per day" />
                <KeyValues columns={3} rows={a.adminExtras} />
              </div>
            </Block>
            <Block n={3} title="Search match" description="From the daily search counter (S 12.1).">
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <p className="mb-1 text-caption">Search words that found it</p>
                    <ul className="space-y-1 text-sm">{a.searchWords.map((w) => <li key={w.word} className="flex justify-between gap-3"><span>{w.word}</span><span className="tabular-nums text-muted">{formatNumber(w.count)}</span></li>)}</ul>
                  </div>
                  <div>
                    <p className="mb-1 text-caption">Products that never matched</p>
                    <ul className="space-y-1 text-sm">{a.neverMatched.map((w) => <li key={w}>{w}</li>)}</ul>
                  </div>
                  <KeyValues columns={1} rows={[{ label: "Match level", value: a.matchLevel }]} />
                </div>
                <LineChart points={a.searchSeries} label="Searches that found it per day" />
              </div>
            </Block>
            <Block n={4} title="Every item" description="Each Offer, Event, Auction and Opportunity." action={a.items.length > 0 ? <BlockDownload block="items" listingName={listingName} win={win} data={a} /> : undefined}>
              {a.items.length === 0 ? (
                <p className="text-meta">No Offers, Events, Auctions or Opportunities.</p>
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-sm">
                      <thead className="text-xs text-muted uppercase"><tr>{ITEM_COLUMNS.filter((h) => h !== "Type").map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead>
                      <tbody className="divide-y divide-line">
                        {a.items.map((i) => (
                          <tr key={i.id}>
                            <td className="py-2 pr-3 font-medium">{i.title}</td><td className="pr-3">{i.state}</td>
                            {[i.views, i.saves, i.shares, i.contacts, i.impressions, i.daysBought, i.daysUsed, i.daysLeft].map((v, k) => <td key={k} className="pr-3 tabular-nums">{formatNumber(v)}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <LineChart points={a.itemSeries} label="Item views per day" />
                </div>
              )}
            </Block>
            <Block n={5} title="Compared with similar" description={`Live listings with the same lowest-level category in the same city. Never shown to any business. Nightly batch · ${formatDateTime(a.comparisonGeneratedAt)}.`}>
              {a.comparison.similarCount < a.comparison.minimum ? (
                <Notice tone="info">Not enough similar listings</Notice>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-muted uppercase"><tr><th className="py-2 font-medium">Metric</th><th className="py-2 font-medium">This listing</th><th className="py-2 font-medium">Median of {a.comparison.similarCount}</th></tr></thead>
                  <tbody className="divide-y divide-line">{a.comparison.rows.map((r) => <tr key={r.metric}><td className="py-2">{r.metric}</td><td className="tabular-nums">{r.listing}</td><td className="tabular-nums">{r.median}</td></tr>)}</tbody>
                </table>
              )}
            </Block>
            <Block n={6} title="Safety">
              <KeyValues columns={3} rows={[{ label: "Reports received", value: String(a.safety.reports) }, { label: "Violations", value: String(a.safety.violations) }, { label: "Ladder position", value: `Rung ${a.safety.ladderRung}` }]} />
            </Block>
            <Can permission="OPEN_FOLLOWER_LISTS" fallback={<Notice tone="info">Blocks 7 and 8 (Followers, Saved by) need the follower-list permission.</Notice>}>
              <div className="grid gap-4 lg:grid-cols-2">
                <PeopleList source={{ type: "listing", id: listingId }} kind="followers" count={a.followerCount} />
                <PeopleList source={{ type: "listing", id: listingId }} kind="saved" count={a.savedByCount} />
              </div>
            </Can>
          </div>
        )}
      </QueryBoundary>
    </div>
  );
}
