import { Badge } from "@/components/ui/badge";
import { S, at } from "@/lib/data";

// Hit rate at k as stops on a line: the share of the 25 answerable questions with the evidence in the top k passages.
export function Stops() {
  const ks = [1, 3, 5, 10];
  return (
    <figure>
      <figcaption className="text-[15px] text-muted-foreground">Share of the 25 answerable questions with the evidence in the top k passages</figcaption>
      <ol className="mt-6 ml-3 border-l-[6px] border-mark">
        {ks.map((k) => {
          const used = k === S.answers.k;
          return (
            <li key={k} className="relative pb-6 pl-7 last:pb-0">
              <span aria-hidden className={`absolute top-1 -left-[15px] size-6 rounded-full border-[5px] bg-white ${used ? "border-foreground" : "border-mark"}`} />
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="w-16 text-[17px] font-bold">Top {k}</span>
                <span className="tabular text-[26px] font-extrabold leading-none">{Math.round(at(k).hit * 100)}%</span>
                {used && <Badge className="rounded-full bg-foreground px-2.5 text-[13px] text-background">The model reads these</Badge>}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-[13px] text-muted-foreground">
        Relevant means a chunk covers at least half of a hand-labelled evidence quote. Source: <code className="font-mono">p1_rag/results/retrieval_metrics.json</code>.
      </p>
    </figure>
  );
}

const LO = 0.45, HI = 0.9;
const X = (v: number) => `${(((v - LO) / (HI - LO)) * 100).toFixed(2)}%`;

// Top-1 cosine similarity for every question, against the refusal threshold, drawn as three short lines of stops.
// Plain HTML positioned in percent, so it keeps full-size labels at any width.
export function GateStrip() {
  const min = S.answers.min_score;
  const rows: { label: string; short: string; vals: number[]; kind: "ans" | "near" | "off" }[] = [
    { label: `On-topic, answerable (${S.top1_scores.answerable.length})`, short: `Answerable (${S.top1_scores.answerable.length})`, vals: S.top1_scores.answerable.map((r) => r.top1), kind: "ans" },
    { label: `On-topic, but the documents don’t say (${S.top1_scores.unanswerable.length})`, short: `Documents don’t say (${S.top1_scores.unanswerable.length})`, vals: S.top1_scores.unanswerable.map((r) => r.top1), kind: "near" },
    { label: `Off-topic (${S.offtopic.rows.length})`, short: `Off-topic (${S.offtopic.rows.length})`, vals: S.offtopic.rows.map((r) => r.top1_score), kind: "off" },
  ];
  const line = { ans: "bg-mark", near: "bg-foreground", off: "bg-branch" } as const;
  const dot = { ans: "size-2.5 border-2 border-foreground sm:size-3.5 sm:border-[3px]", near: "size-3 border-[3px] border-foreground sm:size-4 sm:border-4", off: "size-3 border-[3px] border-branch-ink sm:size-4 sm:border-4" } as const;
  return (
    <figure>
      <figcaption className="text-[15px] text-muted-foreground">How close the best passage was to each question (cosine similarity of the top match)</figcaption>
      <div className="relative mt-5 pt-8 pb-7">
        <div aria-hidden className="absolute top-0 bottom-7 left-0 rounded-l-[10px] bg-branch/[0.07]" style={{ width: X(min) }} />
        <div aria-hidden className="absolute top-0 bottom-7 border-l-[3px] border-dashed border-branch" style={{ left: X(min) }} />
        <p aria-hidden className="absolute top-1 left-2 text-[12px] font-bold text-branch-ink sm:text-[13px]"><span className="sm:hidden">Refused</span><span className="hidden sm:inline">Refused before any model call</span></p>
        <p aria-hidden className="absolute top-1 pl-2 text-[12px] font-bold text-branch-ink sm:text-[13px]" style={{ left: X(min) }}>{min.toFixed(2)}</p>
        <ul className="relative space-y-5">
          {rows.map((r) => {
            const lo = Math.min(...r.vals), hi = Math.max(...r.vals);
            return (
              <li key={r.label} role="img" aria-label={`${r.label}: best-match scores from ${lo.toFixed(2)} to ${hi.toFixed(2)}`}>
                <p aria-hidden className="text-[14px] font-semibold" style={{ paddingLeft: r.kind === "off" ? "0.5rem" : `calc(${X(min)} + 0.75rem)` }}>
                  <span className="sm:hidden">{r.short}</span><span className="hidden sm:inline">{r.label}</span>
                </p>
                <div aria-hidden className="relative mt-2 h-5">
                  <span className={`absolute top-1/2 h-[5px] -translate-y-1/2 rounded-full ${line[r.kind]}`}
                    style={{ left: `calc(${X(lo)} - 8px)`, width: `calc(${X(hi)} - ${X(lo)} + 16px)` }} />
                  {r.vals.map((v, i) => (
                    <span key={i} className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white ${dot[r.kind]}`} style={{ left: X(v) }} />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        <div aria-hidden className="absolute right-0 bottom-0 left-0 h-5">
          {[0.5, 0.6, 0.7, 0.8, 0.9].map((t) => (
            <span key={t} className={`tabular absolute text-[12px] text-muted-foreground ${t === 0.9 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: X(t) }}>{t.toFixed(1)}</span>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[13px] text-muted-foreground">
        The 3 near-miss questions scored above the threshold, so the gate let them through and the model’s own rule refused them (it must reply NO_ANSWER when the
        passages don’t contain the answer). Source: <code className="font-mono">retrieval_metrics.json</code>, <code className="font-mono">offtopic_probe.json</code>.
      </p>
    </figure>
  );
}
