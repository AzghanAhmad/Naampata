import { Inline, plain } from "./inline";
import { cn } from "@/lib/cn";

export type Block =
  | { type: "heading"; level: number; text: string }
  | { type: "p" | "quote" | "summary"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; rows: string[][] };

const slug = (t: string) => plain(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

/**
 * Layout of the company website's legal pages: navy header with the document title, entity details,
 * a contents list, then the full text. The first eight blocks of every document are its header.
 */
export function LegalDocument({ blocks, after }: { blocks: Block[]; after?: React.ReactNode }) {
  const text = (i: number) => (blocks[i] && "text" in blocks[i] ? (blocks[i] as { text: string }).text : "");
  const body = blocks.slice(8);
  const top = Math.min(...body.filter((b) => b.type === "heading").map((b) => (b as { level: number }).level));
  const toc = body.filter((b): b is Extract<Block, { type: "heading" }> => b.type === "heading" && b.level === top);

  return (
    <>
      <section className="bg-navy-900 text-white">
        <div className="container-page py-14 sm:py-20">
          <p className="animate-rise text-xs font-bold tracking-[0.2em] text-brand-500 uppercase">Legal Suite</p>
          <h1 className="animate-rise rise-delay-1 mt-3 max-w-3xl text-4xl font-black tracking-tighter sm:text-6xl">{plain(text(5))}</h1>
          <p className="animate-rise rise-delay-2 mt-4 text-sm text-slate-300">{plain(text(6))}</p>
          <p className="animate-rise rise-delay-2 mt-1 text-sm text-slate-300"><Inline text={text(7)} /></p>
          <div className="animate-rise rise-delay-3 mt-8 max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-slate-300 [&_a]:text-brand-500">
            <p className="font-semibold text-white">{text(1)}</p>
            <p className="mt-1">{text(2)}</p>
            <p className="mt-1">{text(3)}</p>
            <p className="mt-1"><Inline text={text(4)} /></p>
          </div>
        </div>
      </section>

      <div className="container-page grid gap-10 py-12 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <nav aria-label="Contents" className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-4 shadow-card">
            <p className="px-2 pb-2 text-xs font-bold tracking-widest text-muted uppercase">Contents</p>
            <ol className="space-y-0.5">
              {toc.map((h) => (
                <li key={h.text}>
                  <a href={`#${slug(h.text)}`} className="block rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-navy-50 hover:text-ink">{plain(h.text)}</a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
        <article className="min-w-0 space-y-4 text-[15px] leading-7 text-ink/90">
          {body.map((b, i) => (
            <Render key={i} b={b} top={top} />
          ))}
        </article>
      </div>
      {after}
    </>
  );
}

function Render({ b, top }: { b: Block; top: number }) {
  switch (b.type) {
    case "heading": {
      const depth = b.level - top;
      if (depth <= 0) return <h2 id={slug(b.text)} className="scroll-mt-24 border-t border-line pt-8 text-2xl font-bold tracking-tight text-ink first:border-0 first:pt-0">{plain(b.text)}</h2>;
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
      return <p><Inline text={b.text} /></p>;
  }
}
