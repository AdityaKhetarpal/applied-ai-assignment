"use client";
import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SCALES, costs } from "@/lib/cost";
import { usd } from "@/lib/data";
import { cn } from "@/lib/utils";

const QUERIES = [10_000, 30_000, 100_000, 300_000, 1_000_000, 3_000_000, 10_000_000];
const short = (n: number) => (n >= 1e6 ? `${n / 1e6}M` : `${n / 1e3}K`);

// Monthly cost at a chosen index size and query volume, from the same formula as eval/cost_model.py.
export default function CostCalc() {
  const [n, setN] = useState<(typeof SCALES)[number]>(1_000_000);
  const [qi, setQi] = useState(2);
  const q = QUERIES[qi];
  const c = costs(n, q);
  const rows = [
    { name: "LanceDB on its own server", sub: c.instance, v: c.lancedb, self: true },
    { name: "LanceDB inside an API server you already run", sub: "storage and backup only", v: c.embedded, self: true },
    { name: "Pinecone serverless", sub: c.serverless > c.serverlessUsage ? `$50 monthly minimum; usage alone ${usd(c.serverlessUsage)}` : "usage-based", v: c.serverless, self: false },
    { name: "Pinecone pods (legacy)", sub: `${c.pods} × p1.x1, always on`, v: c.podsTotal, self: false },
  ];
  const max = Math.max(...rows.map((r) => r.v));
  return (
    <div className="grid gap-8 rounded-[var(--radius)] border bg-card p-5 sm:p-7 lg:grid-cols-[0.8fr_1.4fr] lg:gap-12">
      <div className="space-y-7">
        <div>
          <p id="cost-n" className="text-[15px] font-bold">Vectors in the index</p>
          <ToggleGroup type="single" variant="outline" spacing={0} aria-labelledby="cost-n" value={String(n)} onValueChange={(v) => v && setN(Number(v) as typeof n)} className="mt-2.5">
            {SCALES.map((s) => (
              <ToggleGroupItem key={s} value={String(s)} aria-label={`${s.toLocaleString("en-US")} vectors`}
                className="h-11 min-w-[4.5rem] bg-white px-4 text-[15px] font-semibold first:rounded-l-full last:rounded-r-full hover:bg-secondary data-[state=on]:bg-foreground data-[state=on]:text-background">
                {short(s)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p id="cost-q" className="text-[15px] font-bold">Queries a month</p>
            <p className="tabular text-[17px] font-bold">{q.toLocaleString("en-US")}</p>
          </div>
          <Slider className="mt-4" min={0} max={QUERIES.length - 1} step={1} value={[qi]} onValueChange={(v) => setQi(v[0])}
            aria-labelledby="cost-q" aria-valuetext={`${q.toLocaleString("en-US")} queries a month`} />
          <div aria-hidden className="mt-2 flex justify-between text-[12px] text-muted-foreground">
            {QUERIES.map((x) => <span key={x} className="tabular">{short(x)}</span>)}
          </div>
        </div>
      </div>

      <div>
        <ul aria-live="polite" className="space-y-4">
          {rows.map((r) => (
            <li key={r.name}>
              <div className="flex items-baseline justify-between gap-4">
                <p className="text-[15px] font-semibold">{r.name}</p>
                <p className="tabular shrink-0 text-[17px] font-extrabold">{usd(r.v)}<span className="text-[13px] font-normal text-muted-foreground"> a month</span></p>
              </div>
              <p className="text-[13px] text-muted-foreground">{r.sub}</p>
              <div className="mt-1.5 h-2.5 rounded-full bg-secondary">
                <div className={cn("h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none", r.self ? "bg-mark" : "bg-foreground")}
                  style={{ width: `${Math.max(1.5, (r.v / max) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 border-t pt-4 text-[15px]">
          {c.serverless < rows[0].v
            ? `At this size and volume, Pinecone serverless is ${usd(rows[0].v - c.serverless)} a month cheaper than a dedicated LanceDB server.`
            : `At this size and volume, a dedicated LanceDB server is ${usd(Math.min(c.serverless, c.podsTotal) - rows[0].v)} a month cheaper than the cheapest managed option.`}
          {" "}<span className="text-muted-foreground">The data is {c.dataGb.toFixed(2)} GB at {c.recordB.toLocaleString("en-US")} bytes per record, measured on the real index.</span>
        </p>
      </div>
    </div>
  );
}
