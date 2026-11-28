import { S, at, pct } from "@/lib/data";

// Hit rate at k: the share of the 25 answerable questions whose labelled evidence is in the top k passages.
export function HitBars() {
  const ks = [1, 3, 5, 10];
  return (
    <figure className="chart">
      <figcaption className="chart-cap">Share of the 25 answerable questions with the evidence in the top k passages</figcaption>
      <ol className="bars">
        {ks.map((k) => {
          const m = at(k);
          return (
            <li key={k} className={k === S.answers.k ? "on" : undefined}>
              <span className="bar-k">Top {k}{k === S.answers.k ? ", used" : ""}</span>
              <span className="bar-track"><i style={{ width: `${m.hit * 100}%` }} /></span>
              <span className="bar-v">{pct(m.hit)}</span>
            </li>
          );
        })}
      </ol>
      <p className="source">
        Relevant means a chunk covers at least half of a hand-labelled evidence quote. Source: <code>p1_rag/results/retrieval_metrics.json</code>.
      </p>
    </figure>
  );
}

const LO = 0.45, HI = 0.9;
const f = (v: number) => (v - LO) / (HI - LO);
const x = (v: number) => `${f(v) * 100}%`;
// Overlays span the plot column only, which starts after the label column (--lab).
const ox = (v: number) => `calc(var(--lab) + (100% - var(--lab)) * ${f(v).toFixed(4)})`;

// Top-1 cosine similarity for every question, against the refusal threshold.
export function GateLine() {
  const answerable = S.top1_scores.answerable.map((r) => r.top1);
  const near = S.top1_scores.unanswerable.map((r) => r.top1);
  const off = S.offtopic.rows.map((r) => r.top1_score);
  const rows: [string, number[], string][] = [
    [`On-topic, answerable (${answerable.length})`, answerable, "d-ans"],
    [`On-topic, but the documents don't say (${near.length})`, near, "d-near"],
    [`Off-topic (${off.length})`, off, "d-off"],
  ];
  const ticks = [0.5, 0.7, 0.8, 0.9];   // 0.60 is labelled on the threshold line itself
  return (
    <figure className="chart gate">
      <figcaption className="chart-cap">How close the best passage was to each question (cosine similarity of the top match)</figcaption>
      <div className="gate-plot">
        <div className="gate-zone" style={{ width: `calc((100% - var(--lab)) * ${f(S.answers.min_score).toFixed(4)})` }}><span>Refused before any model call</span></div>
        <div className="gate-line" style={{ left: ox(S.answers.min_score) }}><span>{S.answers.min_score.toFixed(2)}</span></div>
        {rows.map(([label, vals, cls]) => (
          <div className="gate-row" key={label}>
            <span className="gate-label">{label}</span>
            <div className="gate-track" role="img" aria-label={`${label}: scores from ${Math.min(...vals).toFixed(2)} to ${Math.max(...vals).toFixed(2)}`}>
              {vals.map((v, i) => <i key={i} className={cls} style={{ left: x(v) }} />)}
            </div>
          </div>
        ))}
        <div className="gate-axis" aria-hidden="true">
          {ticks.map((t) => <span key={t} style={{ left: ox(t) }}>{t.toFixed(1)}</span>)}
        </div>
      </div>
      <p className="source">
        The 3 near-miss questions scored above the threshold, so the gate let them through and the model&apos;s own rule refused them (it must reply
        NO_ANSWER when the passages don&apos;t contain the answer). Source: <code>retrieval_metrics.json</code>, <code>offtopic_probe.json</code>.
      </p>
    </figure>
  );
}
