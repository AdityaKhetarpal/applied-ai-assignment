"use client";
import { useEffect, useMemo, useState } from "react";
import { CATEGORY, CRIT_NAME, identical, pickName, type Case, type Order } from "@/lib/data";

const FILTERS = [
  ["all", "All 30"],
  ["flipped", "Order flipped it"],
  ["decisive", "Clear winner"],
] as const;

function Verdict({ o, who }: { o: Order; who: "naive" | "fixed" }) {
  const first = o.order === "xy" ? "v1" : "v2";
  const p = pickName(o.winner);
  return (
    <div className={`vd ${who}`}>
      <span className="vd-order">{first} shown first</span>
      <b className="vd-pick">{p === "tie" ? "Tie" : p === "no verdict" ? "No valid verdict" : `${p} wins`}{p === first && who === "naive" ? ", the first shown" : ""}</b>
      {o.rationale && <q>{o.rationale}</q>}
    </div>
  );
}

export default function CaseBrowser({ cases }: { cases: Case[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [sel, setSel] = useState("c14");
  useEffect(() => {
    const h = location.hash.slice(1);
    if (/^c\d\d$/.test(h)) setSel(h);
  }, []);
  const list = useMemo(() => {
    if (filter === "flipped") return cases.filter((c) => c.baseline.flip);
    if (filter === "decisive") return cases.filter((c) => c.mitigated.final !== "tie");
    return cases;
  }, [cases, filter]);
  const c = cases.find((x) => x.id === sel) ?? cases[0];
  const m = c.mitigated;
  const pick = (id: string) => { setSel(id); history.replaceState(null, "", `#${id}`); };
  const finalName = (f: string) => (f === "x" ? "v1 wins" : f === "y" ? "v2 wins" : "tie");

  return (
    <div className="browser">
      <div className="br-side">
        <div className="seg" role="group" aria-label="Show">
          {FILTERS.map(([k, label]) => (
            <button key={k} type="button" className={filter === k ? "on" : undefined} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
        <ul className="br-list">
          {list.map((x) => (
            <li key={x.id}>
              <button type="button" className={`br-item${x.id === c.id ? " on" : ""}`} aria-current={x.id === c.id ? "true" : undefined} onClick={() => pick(x.id)}>
                <span className="br-cat">{CATEGORY[x.category] ?? x.category}{x.baseline.flip ? <b className="mini flip">flipped</b> : null}</span>
                <span className="br-q">{x.input}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <article className="br-main" aria-live="polite">
        <p className="br-meta">Case {c.id.replace("c", "")}, {(CATEGORY[c.category] ?? c.category).toLowerCase()}. System prompt: &ldquo;{c.system_prompt}&rdquo;</p>
        <h2 className="br-title">{c.input}</h2>
        {c.expected && <p className="br-ref"><span>Reference answer</span>{c.expected}</p>}
        {identical(c) && <p className="br-same">The two prompt versions produced word-for-word the same answer here.</p>}

        <div className="pair">
          {(["v1", "v2"] as const).map((v) => (
            <section key={v} className="ans">
              <h3>Prompt {v} <span>{v === "v1" ? c.v1_words : c.v2_words} words</span></h3>
              <pre className="ans-text">{v === "v1" ? c.v1 : c.v2}</pre>
            </section>
          ))}
        </div>

        <h3 className="br-h">Verdicts in both orders</h3>
        <div className="vgrid">
          <div className="vcol">
            <p className="vhead naive">Naive judge: {c.baseline.flip ? "changed its verdict when the order was swapped" : "same verdict in both orders"}. Final: {finalName(c.baseline.final)}.</p>
            {c.baseline.orders.map((o) => <Verdict key={o.order} o={o} who="naive" />)}
          </div>
          <div className="vcol">
            <p className="vhead fixed">Fixed judge: {m.flip ? "the two orders disagreed, so it counts as a tie" : "same verdict in both orders"}. Final: {finalName(m.final)}.</p>
            {m.orders.map((o) => <Verdict key={o.order} o={o} who="fixed" />)}
          </div>
        </div>

        <h3 className="br-h">The fixed judge&apos;s scores, averaged over both orders</h3>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Scores by criterion">
          <table>
            <thead><tr><th scope="col">Criterion</th><th scope="col">v1</th><th scope="col">v2</th></tr></thead>
            <tbody>
              {Object.keys(CRIT_NAME).map((k) => (
                <tr key={k}><th scope="row">{CRIT_NAME[k]}</th><td>{m.scores_x?.[k]?.toFixed(1) ?? "–"}</td><td>{m.scores_y?.[k]?.toFixed(1) ?? "–"}</td></tr>
              ))}
              <tr className="tot"><th scope="row">Weighted overall, and pass or fail</th>
                <td>{m.overall_x?.toFixed(2)} {m.passed_x ? "pass" : "fail"}</td><td>{m.overall_y?.toFixed(2)} {m.passed_y ? "pass" : "fail"}</td></tr>
            </tbody>
          </table>
        </div>
        {c.notes && <p className="source">Grading note for this case: {c.notes}</p>}
      </article>
    </div>
  );
}
