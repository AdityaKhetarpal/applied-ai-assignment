import type { Passage } from "@/lib/data";
import { cn } from "@/lib/utils";

// For display only: drop Markdown syntax the source documents carry (code fences, inline backticks, bold markers,
// "##" headings), which reads as noise and which Overpass draws over the next letter. Offsets and lengths use the raw text.
export const tidy = (s: string) =>
  s.replace(/```[A-Za-z0-9_+-]*\s?/g, "").replace(/`/g, "").replace(/\*\*/g, "").replace(/(^|\s)#{2,6}\s/g, "$1");

// Passage text with the hand-labelled evidence marked. With `around`, only a window of text near the first
// evidence span is shown, so a 2,000-character chunk fits on screen.
export default function PassageText({ p, around, className }: { p: Passage; around?: number; className?: string }) {
  const t = p.text;
  const spans = [...p.evidence].sort((a, b) => a[0] - b[0]);
  let from = 0, to = t.length;
  if (around != null) {
    if (spans.length) {
      from = Math.max(0, spans[0][0] - around);
      to = Math.min(t.length, spans[0][1] + around);
    } else {
      to = Math.min(t.length, around * 2);
    }
    // cut on word boundaries
    if (from > 0) from = t.indexOf(" ", from) + 1;
    if (to < t.length) to = Math.max(from, t.lastIndexOf(" ", to));
  }
  const parts: React.ReactNode[] = [];
  let i = from;
  spans.forEach(([s, e], k) => {
    const a = Math.max(s, i), b = Math.min(e, to);
    if (b <= a) return;
    if (a > i) parts.push(tidy(t.slice(i, a)));
    parts.push(<mark key={k} className="ev">{tidy(t.slice(a, b))}</mark>);
    i = b;
  });
  if (i < to) parts.push(tidy(t.slice(i, to)));
  return (
    <p className={cn("text-[15px] leading-relaxed [overflow-wrap:anywhere]", className)}>
      {from > 0 && "… "}
      {parts}
      {to < t.length && " …"}
    </p>
  );
}

// The answer with each [n] turned into a link to passage n.
export function CitedText({ text, prefix, active }: { text: string; prefix: string; active?: number }) {
  const bits = text.split(/(\[\d+\])/g);
  return (
    <>
      {bits.map((b, i) => {
        const m = /^\[(\d+)\]$/.exec(b);
        if (!m) return <span key={i}>{b}</span>;
        const n = +m[1];
        return (
          <a key={i} href={`#${prefix}-p${n}`} aria-label={`Source passage ${n}`}
            className={cn("relative mx-0.5 inline-grid size-[1.45em] after:absolute after:-inset-2 after:content-[''] translate-y-[-0.08em] place-items-center rounded-full border-2 border-mark-ink align-middle text-[0.72em] font-extrabold leading-none text-mark-ink no-underline transition-colors hover:bg-mark-ink hover:text-white",
              active === n && "bg-mark-ink text-white")}>
            {n}
          </a>
        );
      })}
    </>
  );
}
