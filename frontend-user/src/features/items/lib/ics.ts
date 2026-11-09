import type { ItemBase } from "@/types/item";
import { venueAddress } from "./location";

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545 lines longer than 75 octets are folded. */
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
}

/**
 * AU 4.3.1 calendar file: title, Auction starts, Auction ends, venue address or bidding link, and a link
 * back to the auction page. The real file is built on the server from stored fields; this mirror is used
 * only in mock mode so the flow is demoable.
 */
export function buildAuctionIcs(item: Pick<ItemBase, "id" | "title" | "startsAt" | "endsAt" | "venue" | "auction">, pageUrl: string): string {
  const where = item.venue ? venueAddress(item.venue) : item.auction?.biddingLink ?? "Online";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NAAMPATA//Auctions//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:auction-${item.id}@naampata`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(item.startsAt!)}`,
    `DTEND:${stamp(item.endsAt ?? item.startsAt!)}`,
    `SUMMARY:${esc(item.title)}`,
    `LOCATION:${esc(where)}`,
    `URL:${pageUrl}`,
    `DESCRIPTION:${esc(pageUrl)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n");
}

/**
 * EV 4.3.1 calendar file: title, Event starts, Event ends, venue address or join link, and a link back to the
 * event page. Mock-mode mirror of the server-built file.
 */
export function buildEventIcs(item: Pick<ItemBase, "id" | "title" | "startsAt" | "endsAt" | "venue"> & { details?: Record<string, unknown> }, pageUrl: string): string {
  const join = typeof item.details?.joinLink === "string" ? item.details.joinLink : undefined;
  const where = item.venue ? venueAddress(item.venue) : join ?? "Online";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NAAMPATA//Events//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:event-${item.id}@naampata`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(item.startsAt!)}`,
    `DTEND:${stamp(item.endsAt ?? item.startsAt!)}`,
    `SUMMARY:${esc(item.title)}`,
    `LOCATION:${esc(where)}`,
    `URL:${pageUrl}`,
    `DESCRIPTION:${esc(pageUrl)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n");
}
