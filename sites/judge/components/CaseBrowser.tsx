"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CATEGORY, CRIT_NAME, identical, pickName, type Case, type Order } from "@/lib/data";
import { cn } from "@/lib/utils";

const FILTERS = [
  ["all", "All 30"],
  ["flipped", "Order flipped it"],
  ["decisive", "Clear winner"],
] as const;
type Filter = (typeof FILTERS)[number][0];

function Verdict({ o, who }: { o: Order; who: "naive" | "fixed" }) {
  const first = o.order === "xy" ? "v1" : "v2";
  const p = pickName(o.winner);
  return (
    <div className={cn("rounded-lg border bg-background p-3", who === "fixed" && "border-foreground/30")}>
      <p className="label">{first} shown first</p>
      <p className="mt-1 font-medium">{p === "tie" ? "Tie" : p === "no verdict" ? "No valid verdict" : `${p} wins`}{p === first && who === "naive" ? ", the first shown" : ""}</p>
      {o.rationale && <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">“{o.rationale}”</p>}
    </div>
  );
}

export default function CaseBrowser({ cases }: { cases: Case[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sel, setSel] = useState("c14");
  const detail = useRef<HTMLElement>(null);
  // a link to /cases#c07 opens that case; the hash is read after the first paint and on every change
  useEffect(() => {
    const read = () => { const h = location.hash.slice(1); if (/^c\d\d$/.test(h)) setSel(h); };
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", read); };
  }, []);
  const list = useMemo(() => {
    if (filter === "flipped") return cases.filter((c) => c.baseline.flip);
    if (filter === "decisive") return cases.filter((c) => c.mitigated.final !== "tie");
    return cases;
  }, [cases, filter]);
  const c = cases.find((x) => x.id === sel) ?? cases[0];
  const m = c.mitigated;
  const pick = (id: string) => {
    setSel(id);
    history.replaceState(null, "", `#${id}`);
    // on a phone the detail sits under the list: take the reader to it
    if (window.matchMedia("(max-width: 1023px)").matches) detail.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const finalName = (f: string) => (f === "x" ? "v1 wins" : f === "y" ? "v2 wins" : "tie");

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-24">
        <ToggleGroup type="single" value={filter} onValueChange={(v) => v && setFilter(v as Filter)} variant="outline" aria-label="Show"
          className="w-full rounded-full bg-card">
          {FILTERS.map(([k, label], i) => (
            <ToggleGroupItem key={k} value={k} className={cn("h-11 flex-1 px-2 text-[13px] hover:bg-secondary data-[state=on]:bg-foreground data-[state=on]:text-background sm:text-sm",
              i === 0 && "data-[spacing=0]:first:rounded-l-full", i === FILTERS.length - 1 && "data-[spacing=0]:last:rounded-r-full")}>{label}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="label mt-3" aria-live="polite">{list.length} of {cases.length} cases</p>
        {list.length === 0 ? (
          <div className="mt-3 grid justify-items-start gap-3 rounded-xl border border-dashed p-5">
            <p>No cases match this filter.</p>
            <Button variant="outline" className="h-11 rounded-full bg-card hover:bg-secondary" onClick={() => setFilter("all")}>Show all 30</Button>
          </div>
        ) : (
          <ScrollArea className="mt-3 h-[300px] rounded-xl border bg-card lg:h-[calc(100vh-220px)]">
            <ul>
              {list.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => pick(x.id)} aria-current={x.id === c.id ? "true" : undefined}
                    className={cn("grid w-full gap-1 border-b px-4 py-3 text-left transition-colors hover:bg-secondary/60 focus-visible:-outline-offset-2",
                      x.id === c.id && "bg-secondary hover:bg-secondary")}>
                    <span className="flex items-center gap-2 font-mono text-[13px] text-muted-foreground">
                      {x.id.replace("c", "")} · {CATEGORY[x.category] ?? x.category}
                      {x.baseline.flip && <span className="rounded-full bg-mark px-2 py-0.5 font-sans text-[12px] font-medium text-foreground">flipped</span>}
                    </span>
                    <span className="line-clamp-2 text-[15px] leading-snug">{x.input}</span>
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </div>

      <article ref={detail} className="min-w-0 scroll-mt-24" aria-live="polite">
        <p className="label">Case {c.id.replace("c", "")} · {(CATEGORY[c.category] ?? c.category).toLowerCase()}</p>
        <h2 className="mt-2 text-balance text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">{c.input}</h2>
        <p className="mt-3 text-[15px] text-muted-foreground">System prompt: “{c.system_prompt}”</p>
        {c.expected && <p className="mt-3 rounded-lg border bg-card px-4 py-3 text-[15px]"><span className="label block">Reference answer</span>{c.expected}</p>}
        {identical(c) && <Badge variant="secondary" className="mt-3 h-auto whitespace-normal rounded-2xl px-3 py-1.5 text-left text-[13px] leading-snug">Both prompt versions wrote word-for-word the same answer</Badge>}

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {(["v1", "v2"] as const).map((v) => (
            <section key={v} className="rounded-xl border bg-card p-4">
              <h3 className="flex items-baseline justify-between gap-3 font-medium">Prompt {v}<span className="font-mono text-[13px] font-normal text-muted-foreground">{v === "v1" ? c.v1_words : c.v2_words} words</span></h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{v === "v1" ? c.v1 : c.v2}</p>
            </section>
          ))}
        </div>

        <h3 className="mt-8 text-lg font-semibold">Verdicts in both orders</h3>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <p className="text-[15px]"><span className="font-medium">Naive judge:</span> {c.baseline.flip ? "changed its verdict when the order swapped" : "same verdict in both orders"}. Final: {finalName(c.baseline.final)}.</p>
            {c.baseline.orders.map((o) => <Verdict key={o.order} o={o} who="naive" />)}
          </div>
          <div className="grid content-start gap-2">
            <p className="text-[15px]"><span className="font-medium">Fixed judge:</span> {m.flip ? "the orders disagreed, so it counts as a tie" : "same verdict in both orders"}. Final: {finalName(m.final)}.</p>
            {m.orders.map((o) => <Verdict key={o.order} o={o} who="fixed" />)}
          </div>
        </div>

        <h3 className="mt-8 text-lg font-semibold">The fixed judge’s scores, averaged over both orders</h3>
        <div className="mt-3 rounded-xl border bg-card">
          <Table className="text-[15px]">
            <TableHeader><TableRow><TableHead className="pl-4">Criterion</TableHead><TableHead className="text-right">v1</TableHead><TableHead className="pr-4 text-right">v2</TableHead></TableRow></TableHeader>
            <TableBody>
              {Object.keys(CRIT_NAME).map((k) => (
                <TableRow key={k}><TableCell className="whitespace-normal pl-4">{CRIT_NAME[k]}</TableCell>
                  <TableCell className="text-right font-mono tabular">{m.scores_x?.[k]?.toFixed(1) ?? "–"}</TableCell>
                  <TableCell className="pr-4 text-right font-mono tabular">{m.scores_y?.[k]?.toFixed(1) ?? "–"}</TableCell></TableRow>
              ))}
              <TableRow className="font-medium"><TableCell className="whitespace-normal pl-4">Weighted overall</TableCell>
                <TableCell className="text-right font-mono tabular">{m.overall_x?.toFixed(2)} {m.passed_x ? "pass" : "fail"}</TableCell>
                <TableCell className="pr-4 text-right font-mono tabular">{m.overall_y?.toFixed(2)} {m.passed_y ? "pass" : "fail"}</TableCell></TableRow>
            </TableBody>
          </Table>
        </div>
        {c.notes && <p className="mt-3 text-[14px] text-muted-foreground">Grading note: {c.notes}</p>}
      </article>
    </div>
  );
}
