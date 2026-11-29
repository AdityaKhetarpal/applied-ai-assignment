"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import PassageText, { CitedText } from "@/components/PassageText";
import { ms, outcome, type Question } from "@/lib/data";
import { cn } from "@/lib/utils";

const FILTERS = [
  ["all", "All 28"],
  ["misses", "Misses"],
  ["unanswerable", "Unanswerable"],
] as const;
type Filter = (typeof FILTERS)[number][0];

// Station marker per outcome: a filled green stop for a right answer, an open stop for a correct refusal,
// and the red branch colour for a miss.
const DOT: Record<string, string> = {
  right: "border-mark-ink bg-mark-ink",
  "refused-ok": "border-foreground bg-white",
  missed: "border-branch-ink bg-white",
  wrong: "border-branch-ink bg-branch-ink",
};

export default function Explorer({ initial }: { initial: Question[] }) {
  // the server sends every question without its passages; the full file (with passages) loads after the first paint
  const [data, setData] = useState<Question[]>(initial);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [sel, setSel] = useState("q01");
  const [open, setOpen] = useState<number | null>(null);
  const detail = useRef<HTMLElement>(null);

  useEffect(() => {
    const read = () => { const h = location.hash.slice(1); if (/^[qu]\d\d$/.test(h)) setSel(h); };
    const t = setTimeout(read, 0);
    addEventListener("hashchange", read);
    fetch("/data/questions.json").then((r) => r.json()).then((d: Question[]) => { setData(d); setFull(true); }).catch(() => setFailed(true));
    return () => { clearTimeout(t); removeEventListener("hashchange", read); };
  }, []);

  const list = useMemo(() => {
    if (filter === "misses") return data.filter((q) => q.answerable && (q.refused || !q.correct));
    if (filter === "unanswerable") return data.filter((q) => !q.answerable);
    return data;
  }, [data, filter]);


  const q = data.find((x) => x.id === sel) ?? data[0];
  const o = outcome(q);
  const cited = new Set([...q.answer.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]));
  const pick = (id: string) => {
    setSel(id); setOpen(null);
    history.replaceState(null, "", `#${id}`);
    if (matchMedia("(max-width: 1023px)").matches) detail.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[360px_1fr] lg:gap-10">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <ToggleGroup type="single" variant="outline" spacing={0} value={filter} onValueChange={(v) => v && setFilter(v as Filter)} aria-label="Show" className="w-full">
          {FILTERS.map(([k, label]) => (
            <ToggleGroupItem key={k} value={k} className="h-11 flex-1 bg-white px-3 text-[14px] font-semibold first:rounded-l-full last:rounded-r-full hover:bg-secondary data-[state=on]:bg-foreground data-[state=on]:text-background">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="mt-3 text-[13px] text-muted-foreground" aria-live="polite">{list.length} of {data.length} questions</p>
        {list.length === 0 ? (
          <div className="mt-3 rounded-[var(--radius)] border bg-card p-5">
            <p className="text-[15px]">No questions match this filter.</p>
            <Button variant="outline" className="mt-3 h-11 rounded-full px-5 hover:bg-secondary" onClick={() => setFilter("all")}>Show all 28</Button>
          </div>
        ) : (
          <ScrollArea className="mt-3 h-[340px] rounded-[var(--radius)] border lg:h-[calc(100vh-15rem)]">
            <ul className="relative py-2 before:absolute before:top-6 before:bottom-6 before:left-[25px] before:w-1 before:rounded-full before:bg-mark/60">
              {list.map((x) => {
                const ox = outcome(x);
                const on = x.id === q.id;
                return (
                  <li key={x.id}>
                    <button type="button" onClick={() => pick(x.id)} aria-current={on ? "true" : undefined}
                      className={cn("relative grid w-full grid-cols-[28px_1fr] gap-x-2.5 px-3 py-2.5 text-left transition-colors hover:bg-secondary", on && "bg-secondary")}>
                      <span aria-hidden className={cn("relative z-10 mt-0.5 size-[18px] justify-self-center rounded-full border-[4px]", DOT[ox.key])} />
                      <span>
                        <span className="font-mono text-[12px] text-muted-foreground">{x.id}</span>
                        <span className={cn("block text-[14.5px] leading-snug", on && "font-bold")}>{x.question}</span>
                        <span className="sr-only">{ox.text}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </ScrollArea>
        )}
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] text-muted-foreground" aria-label="Key">
          <li className="flex items-center gap-2"><span aria-hidden className={cn("size-3.5 rounded-full border-[3px]", DOT.right)} />Right, cited</li>
          <li className="flex items-center gap-2"><span aria-hidden className={cn("size-3.5 rounded-full border-[3px]", DOT["refused-ok"])} />Refused, correctly</li>
          <li className="flex items-center gap-2"><span aria-hidden className={cn("size-3.5 rounded-full border-[3px]", DOT.missed)} />Refused, wrongly</li>
          <li className="flex items-center gap-2"><span aria-hidden className={cn("size-3.5 rounded-full border-[3px]", DOT.wrong)} />Not the gold answer</li>
        </ul>
      </div>

      <article ref={detail} aria-live="polite" className="min-w-0 scroll-mt-24">
        <p className="flex items-center gap-2 text-[14px] font-semibold"><span aria-hidden className={cn("size-4 rounded-full border-[4px]", DOT[o.key])} />{o.text}</p>
        <h2 className="mt-2 text-[23px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[32px]">{q.question}</h2>

        <div className="mt-5 rounded-[var(--radius)] bg-foreground p-5 text-background">
          <p className="font-mono text-[12px] uppercase tracking-[0.1em] text-white/70">Answer</p>
          <p className="mt-2 text-[18px] leading-snug [overflow-wrap:anywhere] [&_a]:border-[#7ee0b4] [&_a]:text-[#7ee0b4] [&_a:hover]:bg-[#7ee0b4] [&_a:hover]:text-foreground">
            {q.answer === "NO_ANSWER" ? "NO_ANSWER: the model said the passages don’t contain the answer." : <CitedText text={q.answer} prefix="ex" />}
          </p>
        </div>

        <dl className="mt-5 divide-y border-y text-[15px]">
          <div className="grid gap-1 py-3 sm:grid-cols-[150px_1fr] sm:gap-4"><dt className="font-semibold">Gold answer</dt><dd>{q.answerable ? q.gold : "None: the documents don’t contain it."}</dd></div>
          {q.judge_rationale && (
            <div className="grid gap-1 py-3 sm:grid-cols-[150px_1fr] sm:gap-4"><dt className="font-semibold">Judge model</dt><dd>
              {q.claims_supported} of {q.claims_total} claims supported, relevance {q.relevance} of 5, {q.correct ? "correct" : "not correct"} against the gold answer. “{q.judge_rationale}”
            </dd></div>
          )}
          <div className="grid gap-1 py-3 sm:grid-cols-[150px_1fr] sm:gap-4"><dt className="font-semibold">Best match</dt><dd>cosine similarity <span className="tabular">{q.top_score.toFixed(3)}</span> (the refusal threshold is 0.60)</dd></div>
          <div className="grid gap-1 py-3 sm:grid-cols-[150px_1fr] sm:gap-4"><dt className="font-semibold">Time</dt><dd className="tabular">embed {ms(q.latency_ms.embed_ms)}, search {ms(q.latency_ms.retrieve_ms)}, model {ms(q.latency_ms.llm_ms)}; {q.tokens.total.toLocaleString("en-US")} tokens</dd></div>
        </dl>
        {q.answerable && q.evidence.length > 0 && (
          <p className="mt-4 text-[15px]">Labelled evidence: <mark className="ev">{q.evidence[0].quote}</mark></p>
        )}

        <h3 className="mt-8 text-[20px] font-extrabold">The five passages the model read</h3>
        {!full && (failed ? (
          <div className="mt-4 rounded-[var(--radius)] border bg-card p-6">
            <p className="text-[16px] font-semibold">The passages didn’t load.</p>
            <Button variant="outline" className="mt-3 h-11 rounded-full px-5 hover:bg-secondary" onClick={() => location.reload()}>Reload the page</Button>
          </div>
        ) : <p className="mt-4 rounded-[var(--radius)] border bg-card p-6 text-[16px] text-muted-foreground" role="status">Loading the five passages…</p>)}
        <ol className="relative mt-4 before:absolute before:top-5 before:bottom-5 before:left-[17px] before:w-[6px] before:rounded-full before:bg-mark">
          {q.passages.map((p) => {
            const isOpen = open === p.n;
            const isCited = cited.has(p.n);
            return (
              <li key={p.n} id={`ex-p${p.n}`} className="relative grid scroll-mt-24 grid-cols-[40px_1fr] gap-x-3 pb-3 last:pb-0">
                <span aria-label={`Rank ${p.n}`} className={cn("relative z-10 mt-3 grid size-10 place-items-center rounded-full border-[5px] bg-white text-[15px] font-extrabold",
                  isCited ? "border-mark-ink bg-mark-ink text-white" : "border-foreground")}>{p.n}</span>
                <div className={cn("min-w-0 rounded-[var(--radius)] border px-4 py-3", isCited ? "border-2 border-mark-ink bg-white" : "bg-card")}>
                  <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    <span>{p.title}{p.page ? `, page ${p.page}` : ""}</span>
                    {isCited && <Badge className="rounded-full bg-mark-ink px-2 text-white">cited</Badge>}
                    {p.evidence.length > 0 && <Badge variant="outline" className="rounded-full border-foreground/40 bg-evidence px-2 text-foreground">has the evidence</Badge>}
                  </p>
                  {isOpen ? <PassageText p={p} className="mt-1" /> : <PassageText p={p} around={140} className="mt-1" />}
                  <Button variant="link" className="mt-1 h-auto min-h-10 whitespace-normal px-0 text-left text-[14px] font-semibold text-mark-ink" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.n)}>
                    {isOpen ? "Show less" : `Show the whole passage (${p.text.length.toLocaleString("en-US")} characters)`}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
        {q.call_id && (
          <p className="mt-5 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
            Call <code className="font-mono">{q.call_id}</code> in <code className="font-mono">logs/llm_calls.jsonl</code> holds the full prompt and raw response.
          </p>
        )}
      </article>
    </div>
  );
}
