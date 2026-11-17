import Link from "next/link";

/** Site-relative targets for the pages that already exist here; other legal pages stay on the company site. */
const INTERNAL: Record<string, string> = {
  "/legal/terms-users": "/terms",
  "/legal/privacy": "/privacy",
  "/legal/refund-policy": "/business-terms#paying",
  "/legal/terms-business": "/business-terms",
  "/legal/content-moderation": "/content-policy",
  "/legal/cookie-policy": "/cookies",
  "/legal/dmca": "/copyright",
  "/legal/dpa": "/business-terms#customer-data",
};

function resolveHref(raw: string) {
  try {
    const u = new URL(raw, "https://naampata.com");
    if (u.hostname.replace(/^www\./, "") === "naampata.com") {
      const path = u.pathname.replace(/\/$/, "");
      if (INTERNAL[path]) return { href: INTERNAL[path] + u.hash, internal: true };
      if (path === "/contact" || path === "/about" || path === "") return { href: path || "/", internal: true };
    }
  } catch {
    /* fall through to the raw link */
  }
  return { href: raw, internal: false };
}

const TOKEN = /\u27e6([^\u27e7]*)\u27e7\(([^)]*)\)|__([^_]+)__/g;

/**
 * Renders the extracted inline markup: ⟦label⟧(url) links and __bold__ runs.
 * Content is always rendered as React text, never as HTML (TS 6.10).
 */
export function Inline({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    if (m[3] !== undefined) {
      out.push(<strong key={key++} className="font-semibold text-ink">{m[3]}</strong>);
    } else {
      const { href, internal } = resolveHref(m[2]);
      const cls = "font-medium text-brand-600 underline-offset-2 hover:underline";
      out.push(
        internal ? (
          <Link key={key++} href={href} className={cls}>{m[1]}</Link>
        ) : (
          <a key={key++} href={href} className={cls} {...(href.startsWith("http") ? { target: "_blank", rel: "nofollow noopener noreferrer" } : {})}>{m[1]}</a>
        ),
      );
    }
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export function plain(text: string) {
  return text.replace(TOKEN, (_m, label, _href, bold) => label ?? bold ?? "");
}
