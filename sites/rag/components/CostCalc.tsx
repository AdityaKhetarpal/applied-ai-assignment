"use client";
import { useId, useState } from "react";
import { SCALES, costs } from "@/lib/cost";

const QUERIES = [10_000, 30_000, 100_000, 300_000, 1_000_000, 3_000_000, 10_000_000];
const short = (n: number) => (n >= 1e6 ? `${n / 1e6}M` : `${n / 1e3}K`);
const usd = (x: number) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Monthly cost at a chosen index size and query volume, from the same formula as eval/cost_model.py.
export default function CostCalc() {
  const [n, setN] = useState<(typeof SCALES)[number]>(1_000_000);
  const [qi, setQi] = useState(2);
  const id = useId();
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
    <div className="calc">
      <div className="calc-in">
        <fieldset>
          <legend>Vectors in the index</legend>
          <div className="seg">
            {SCALES.map((s) => (
              <label key={s} className={s === n ? "on" : undefined}>
                <input type="radio" name={`${id}-n`} value={s} checked={s === n} onChange={() => setN(s)} />
                {short(s)}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor={`${id}-q`} className="field-label">Queries per month: <b>{q.toLocaleString("en-US")}</b></label>
          <input id={`${id}-q`} type="range" min={0} max={QUERIES.length - 1} step={1} value={qi} onChange={(e) => setQi(+e.target.value)}
            aria-valuetext={`${q.toLocaleString("en-US")} queries per month`} />
          <div className="range-ticks" aria-hidden="true">{QUERIES.map((x) => <span key={x}>{short(x)}</span>)}</div>
        </div>
      </div>
      <ul className="calc-out" aria-live="polite">
        {rows.map((r) => (
          <li key={r.name} className={r.self ? "self" : "managed"}>
            <span className="co-name">{r.name}<small>{r.sub}</small></span>
            <span className="co-bar"><i style={{ width: `${Math.max(1.5, (r.v / max) * 100)}%` }} /></span>
            <span className="co-v">{usd(r.v)}<small> a month</small></span>
          </li>
        ))}
      </ul>
      <p className="calc-note">
        {c.serverless < rows[0].v
          ? `At this size and volume, Pinecone serverless is ${usd(rows[0].v - c.serverless)} a month cheaper than a dedicated LanceDB server.`
          : `At this size and volume, a dedicated LanceDB server is ${usd(Math.min(c.serverless, c.podsTotal) - rows[0].v)} a month cheaper than the cheapest managed option.`}
        {" "}The data is {c.dataGb.toFixed(2)} GB at {c.recordB.toLocaleString("en-US")} bytes per record, measured on the real index.
      </p>
    </div>
  );
}
