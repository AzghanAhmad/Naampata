import { Inline, plain } from "./inline";
import { cn } from "@/lib/cn";

export type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "p" | "quote" | "summary"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; rows: string[][] };

const slug = (t: string) => plain(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const textOf = (b?: Block) => (b && "text" in b ? b.text : "");

interface Header {
  title: string;
  meta: string[];
  entity: string[];
  bodyStart: number;
}

/**
 * Two document layouts are supported. The current legal pages start with a five-line header
 * (company, title, "Legal page N of 7", where it is published, copyright). The older company-site pages
 * (Refund Policy, Data Processing Agreement) start with eight lines that include the entity details.
 */
function readHeader(blocks: Block[]): Header {
  if (/^Legal page \d+ of \d+/i.test(plain(textOf(blocks[2])))) {
    return { title: plain(textOf(blocks[1])), meta: [textOf(blocks[2]), textOf(blocks[3]), textOf(blocks[4])].filter(Boolean), entity: [], bodyStart: 5 };
  }
  return { title: plain(textOf(blocks[5])), meta: [textOf(blocks[6]), textOf(blocks[7])], entity: [textOf(blocks[1]), textOf(blocks[2]), textOf(blocks[3]), textOf(blocks[4])], bodyStart: 8 };
}

/** A paragraph that is entirely bold is a small heading inside a section. */
const isBoldLine = (t: string) => /^__[^_]+__$/.test(t.trim());

/**
 * `anchors` maps a heading-text prefix to a FIXED id, so links such as /business-terms#paying never depend on section numbers (PRD-02 4.2.1).
 */
export function LegalDocument({ blocks, after, anchors = {} }: { blocks: Block[]; after?: React.ReactNode; anchors?: Record<string, string> }) {
  const idOf = (text: string) => {
    const hit = Object.entries(anchors).find(([prefix]) => plain(text).startsWith(prefix));
    return hit ? hit[1] : slug(text);
  };
  const header = readHeader(blocks);
  const body = blocks.slice(header.bodyStart);
  const levels = body.filter((b) => b.type === "heading").map((b) => (b as { level: number }).level);
  const top = levels.length ? Math.min(...levels) : 2;
  const toc = body.filter((b): b is Extract<Block, { type: "heading" }> => b.type === "heading" && b.level === top);

  return (
    <>
      <section className="bg-navy-900 text-white">
        <div className="container-page py-14 sm:py-20">
          <p className="animate-rise text-xs font-bold tracking-[0.2em] text-brand-500 uppercase">Legal</p>
          <h1 className="animate-rise rise-delay-1 mt-3 max-w-3xl text-4xl font-black tracking-tighter sm:text-6xl">{header.title}</h1>
          {header.meta.map((m, i) => (
            <p key={i} className={cn("animate-rise rise-delay-2 text-sm text-slate-300", i === 0 ? "mt-4" : "mt-1")}><Inline text={m} /></p>
          ))}
          {header.entity.length > 0 && (
            <div className="animate-rise rise-delay-3 mt-8 max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-slate-300 [&_a]:text-brand-500">
              <p className="font-semibold text-white">{header.entity[0]}</p>
              <p className="mt-1">{header.entity[1]}</p>
              <p className="mt-1">{header.entity[2]}</p>
              <p className="mt-1"><Inline text={header.entity[3]} /></p>
            </div>
          )}
        </div>
      </section>

      <div className="container-page grid gap-10 py-12 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav aria-label="Contents" className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-card">
            <p className="px-2 pb-2 text-xs font-bold tracking-widest text-muted uppercase">Contents</p>
            <ol className="space-y-0.5">
              {toc.map((h) => (
                <li key={h.text}>
                  <a href={`#${idOf(h.text)}`} className="block rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-navy-50 hover:text-ink">{plain(h.text)}</a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
        <article className="min-w-0 space-y-4 text-[15px] leading-7 text-ink/90">
          {body.map((b, i) => (
            <Render key={i} b={b} top={top} idOf={idOf} />
          ))}
        </article>
      </div>
      {after}
    </>
  );
}

function Render({ b, top, idOf }: { b: Block; top: number; idOf: (t: string) => string }) {
  switch (b.type) {
    case "heading": {
      const depth = b.level - top;
      if (depth <= 0) return <h2 id={idOf(b.text)} className="scroll-mt-24 border-t border-line pt-8 text-2xl font-bold tracking-tight text-ink first:border-0 first:pt-0">{plain(b.text)}</h2>;
      if (depth === 1) return <h3 className="pt-2 text-lg font-semibold text-ink">{plain(b.text)}</h3>;
      return <h4 className="pt-1 font-semibold text-ink">{plain(b.text)}</h4>;
    }
    case "list": {
      const Tag = b.ordered ? "ol" : "ul";
      return (
        <Tag className={cn("space-y-1.5 pl-5", b.ordered ? "list-decimal" : "list-disc")}>
          {b.items.map((it, i) => <li key={i}><Inline text={it} /></li>)}
        </Tag>
      );
    }
    case "table": {
      const [head, ...rows] = b.rows;
      return (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-navy-50 text-xs font-semibold tracking-wide text-navy-900 uppercase">
              <tr>{head.map((c, i) => <th key={i} scope="col" className="px-4 py-3"><Inline text={c} /></th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r, i) => (
                <tr key={i}>{r.map((c, j) => <td key={j} className="px-4 py-3 align-top"><Inline text={c} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "quote":
      return <blockquote className="border-l-4 border-brand-500 pl-4 italic"><Inline text={b.text} /></blockquote>;
    default:
      return isBoldLine(b.text) ? <h3 className="pt-3 text-base font-bold text-ink">{plain(b.text)}</h3> : <p><Inline text={b.text} /></p>;
  }
}
