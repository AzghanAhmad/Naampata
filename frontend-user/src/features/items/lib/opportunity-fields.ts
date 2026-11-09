import type { ItemDetails } from "@/types/item";

/** BO 4.2 field kinds. Whole numbers are kept as digit strings so `details` stays string | string[] | boolean. */
export type BoFieldKind = "single" | "multi" | "text" | "int" | "intUnit";

export interface BoField {
  key: string;
  label: string;
  kind: BoFieldKind;
  options?: string[];
  /** BO 4.2: text limits are 100 or 150 as stated per field. */
  max?: number;
  required?: boolean;
  /** Shown only while this holds (Reseller amount, Staff count). */
  showIf?: (d: ItemDetails) => boolean;
  /** Which stored key carries the unit for intUnit. */
  unitKey?: string;
}

export interface BoFilter {
  key: string;
  label: string;
  /** "reverse" = the viewer ticks what they have (BO 9.3 Partnership). */
  mode?: "reverse";
}

export interface BoTypeDef {
  type: string;
  helper: string;
  fields: BoField[];
  /** BO 4.3 / BO 9.2: the type's main money field, shown as the card's one money line. */
  moneyKey?: string;
  /** BO 9.2 rank 7: text fields searched for Distribution and Reseller. */
  searchKeys?: string[];
  /** BO 9.3 per-type filters (multi-select) plus toggles handled separately. */
  filters: BoFilter[];
}

const sup = (options: string[]): BoField => ({ key: "support", label: "Support provided", kind: "multi", options });
const MAX = { short: 100, long: 150 } as const;

export const BO_TYPES: BoTypeDef[] = [
  {
    type: "Franchise", helper: "Let others open a branch of your brand", moneyKey: "totalInvestment",
    fields: [
      { key: "franchiseType", label: "Franchise type", kind: "single", required: true, options: ["Unit", "Multi-unit", "Master (city or region rights)"] },
      { key: "totalInvestment", label: "Total investment", kind: "text", max: MAX.short },
      { key: "franchiseFee", label: "Franchise fee", kind: "text", max: MAX.short },
      { key: "royalty", label: "Royalty", kind: "single", options: ["Fixed monthly fee", "Percentage of revenue", "No royalty", "Other"] },
      { key: "agreementLength", label: "Agreement length", kind: "single", options: ["1–3 years", "3–5 years", "5–10 years", "10+ years", "Negotiable"] },
      sup(["Training", "Marketing", "Equipment", "Setup help", "Site selection", "Technology or software", "Ongoing support", "Financing help"]),
      { key: "existingFranchisees", label: "Existing franchisees", kind: "int" },
      { key: "minSpace", label: "Minimum space", kind: "intUnit", unitKey: "minSpaceUnit", options: ["sq ft", "sq m"] },
    ],
    filters: [{ key: "franchiseType", label: "Franchise type" }, { key: "royalty", label: "Royalty" }],
  },
  {
    type: "Distribution & Dealership", helper: "Partners who buy your products in bulk to sell on", moneyKey: "deposit", searchKeys: ["products"],
    fields: [
      { key: "seeking", label: "Seeking", kind: "multi", required: true, options: ["Dealers", "Distributors", "Wholesalers", "Stockists"] },
      { key: "products", label: "Products", kind: "text", max: MAX.long },
      { key: "deposit", label: "Investment or security deposit", kind: "text", max: MAX.short },
      { key: "margin", label: "Margin offered", kind: "single", options: ["Under 5%", "5–10%", "10–20%", "20–30%", "30–40%", "40%+", "Negotiable"] },
      { key: "minimumOrder", label: "Minimum order", kind: "text", max: MAX.short },
      sup(["Marketing material", "Product training", "Exclusive territory", "Returns accepted", "Credit terms", "Delivery support"]),
    ],
    filters: [{ key: "seeking", label: "Seeking" }, { key: "margin", label: "Margin offered" }],
  },
  {
    type: "Reseller & Agency", helper: "People who sell for you on commission or margin", moneyKey: "investmentNeeded", searchKeys: ["willSell"],
    fields: [
      { key: "seeking", label: "Seeking", kind: "multi", required: true, options: ["Resellers", "Commission agents", "Sales agents", "Online resellers"] },
      { key: "willSell", label: "What they will sell", kind: "text", max: MAX.long },
      { key: "earningModel", label: "Earning model", kind: "single", options: ["Commission", "Fixed margin", "Buy and resell", "Salary plus commission", "Other"] },
      { key: "investmentNeeded", label: "Investment needed", kind: "single", options: ["None", "Yes"] },
      { key: "investmentAmount", label: "Amount", kind: "text", max: MAX.short, showIf: (d) => d.investmentNeeded === "Yes" },
      { key: "workMode", label: "Work mode", kind: "multi", options: ["Online", "Field work", "From a shop", "From home"] },
      { key: "experience", label: "Experience needed", kind: "single", options: ["None", "Basic", "Experienced only"] },
      sup(["Product training", "Marketing material", "Samples", "Lead sharing", "Delivery handled"]),
    ],
    filters: [{ key: "seeking", label: "Seeking" }, { key: "workMode", label: "Work mode" }, { key: "experience", label: "Experience needed" }],
  },
  {
    type: "Licensing", helper: "Rent out your brand, recipe or technology under a licence", moneyKey: "fee",
    fields: [
      { key: "whatLicensed", label: "What is licensed", kind: "multi", required: true, options: ["Brand name", "Product or recipe", "Technology or software", "Design or content", "Process or method"] },
      { key: "licenceType", label: "Licence type", kind: "single", options: ["Exclusive (one licensee per area)", "Non-exclusive"] },
      { key: "feeModel", label: "Fee model", kind: "single", options: ["One-time fee", "Annual fee", "Royalty percentage", "Fee plus royalty", "Other"] },
      { key: "fee", label: "Fee", kind: "text", max: MAX.short },
      { key: "licenceLength", label: "Licence length", kind: "single", options: ["1 year", "2–5 years", "5+ years", "Lifetime", "Negotiable"] },
      sup(["Training", "Documentation", "Technical support", "Marketing support", "Updates included"]),
    ],
    filters: [{ key: "whatLicensed", label: "What is licensed" }, { key: "licenceType", label: "Licence type" }],
  },
  {
    type: "Partnership / Joint Venture", helper: "Find a partner to grow or start a project together", moneyKey: "capital",
    fields: [
      { key: "partnershipType", label: "Partnership type", kind: "single", required: true, options: ["Working partner", "Expansion partner (new branch or city)", "Joint venture (new project)", "Strategic alliance"] },
      { key: "partnerBrings", label: "Partner brings", kind: "multi", options: ["Capital", "Skills", "Full-time involvement", "Space or property", "Equipment", "Network and contacts"] },
      { key: "capital", label: "Capital expected", kind: "text", max: MAX.short },
      { key: "profitSharing", label: "Profit sharing", kind: "single", options: ["Equal split", "Based on contribution", "Negotiable"] },
      { key: "role", label: "Role offered", kind: "text", max: MAX.long },
    ],
    filters: [{ key: "partnershipType", label: "Partnership type" }, { key: "partnerBrings", label: "What I can bring", mode: "reverse" }],
  },
  {
    type: "Business for Sale", helper: "Sell your business, a share of it, or its assets", moneyKey: "askingPrice",
    fields: [
      { key: "saleType", label: "Sale type", kind: "single", required: true, options: ["Full business", "Partial share", "Assets only"] },
      { key: "askingPrice", label: "Asking price", kind: "text", max: MAX.short },
      { key: "negotiable", label: "Negotiable", kind: "single", options: ["Yes", "No"] },
      { key: "reasonForSale", label: "Reason for sale", kind: "single", options: ["Relocation", "Retirement", "New venture", "Health", "Partnership ended", "Other"] },
      { key: "yearsInOperation", label: "Years in operation", kind: "int" },
      { key: "monthlyRevenue", label: "Monthly revenue", kind: "text", max: MAX.short },
      { key: "property", label: "Property", kind: "single", options: ["Owned, included in sale", "Rented", "No physical property"] },
      { key: "included", label: "What is included", kind: "multi", options: ["Property", "Equipment", "Stock", "Staff", "Customer base", "Brand name", "Social media accounts", "Supplier contracts"] },
      { key: "staffCount", label: "Staff count", kind: "int", showIf: (d) => Array.isArray(d.included) && d.included.includes("Staff") },
      { key: "handover", label: "Handover support", kind: "single", options: ["Full handover training", "Limited support", "No support"] },
    ],
    // "Negotiable only" is a toggle (negotiable = Yes), so it is not listed as a multi filter.
    filters: [{ key: "saleType", label: "Sale type" }, { key: "property", label: "Property" }],
  },
];

export const boType = (type: string | undefined) => BO_TYPES.find((t) => t.type === type);
export const boFieldsOf = (type: string | undefined, d: ItemDetails = {}) => (boType(type)?.fields ?? []).filter((f) => !f.showIf || f.showIf(d));

export const BO_MAX_INT = 99_999;
export const isBoInt = (s: string) => /^\d{1,5}$/.test(s) && Number(s) <= BO_MAX_INT;

/** BO 4.3: the one money line a card shows, or undefined when the main money field is empty. */
export function boMoneyLine(type: string | undefined, d: ItemDetails | undefined): string | undefined {
  const def = boType(type);
  if (!def?.moneyKey || !d) return undefined;
  const v = d[def.moneyKey];
  if (typeof v !== "string" || !v.trim()) return undefined;
  const labels: Record<string, string> = { totalInvestment: "Total investment", deposit: "Investment or security deposit", fee: "Fee", capital: "Capital expected", askingPrice: "Asking price" };
  if (def.moneyKey === "investmentNeeded") {
    if (v === "None") return "No investment needed";
    return typeof d.investmentAmount === "string" && d.investmentAmount.trim() ? `Investment needed: ${d.investmentAmount.trim()}` : "Investment needed";
  }
  return `${labels[def.moneyKey]}: ${v.trim()}`;
}

/** Filled fields as label/value pairs for the public page; empty ones are never shown (BO 4.4). */
export function boDisplayRows(type: string | undefined, d: ItemDetails = {}): [string, string][] {
  const out: [string, string][] = [];
  for (const f of boFieldsOf(type, d)) {
    const v = d[f.key];
    let s = Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v.trim() : "";
    if (!s) continue;
    if (f.kind === "intUnit" && typeof d[f.unitKey ?? ""] === "string") s = `${s} ${d[f.unitKey!]}`;
    out.push([f.label, s]);
  }
  return out;
}

/** Owner-side label for any stored details key (falls back to the key, spaced). */
export function detailLabel(type: string | undefined, key: string): string {
  const f = boType(type)?.fields.find((x) => x.key === key);
  if (f) return f.label;
  const own: Record<string, string> = { entry: "Entry", price: "Price to attend", joinLink: "Join link", bookingLink: "How to book", minSpaceUnit: "Minimum space unit", confirmedAt: "Confirmed" };
  return own[key] ?? key.replace(/([A-Z])/g, " $1").toLowerCase();
}
