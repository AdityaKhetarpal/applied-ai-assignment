"use client";
import { useEffect, useMemo, useState } from "react";
import PassageText, { CitedText } from "./PassageText";
import { outcome, type Question } from "@/lib/data";

const FILTERS = [
  ["all", "All 28"],
  ["misses", "Misses"],
  ["unanswerable", "Unanswerable"],
] as const;

const f = (x: number) => (x >= 100 ? `${Math.round(x).toLocaleString("en-US")} ms` : `${x.toFixed(1)} ms`);

export default function Explorer() {
  const [data, setData] = useState<Question[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [sel, setSel] = useState<string>("q01");
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const h = location.hash.slice(1);
    if (/^[qu]\d\d$/.test(h)) setSel(h);
    fetch("/data/questions.json").then((r) => r.json()).then(setData).catch(() => setFailed(true));
  }, []);

  const list = useMemo(() => {
    if (!data) return [];
    if (filter === "misses") return data.filter((q) => q.answerable && (q.refused || !q.correct));
    if (filter === "unanswerable") return data.filter((q) => !q.answerable);
    return data;
  }, [data, filter]);

  if (failed) return <p className="note">The questions file didn&apos;t load. Reload the page to try again.</p>;
  if (!data) return <p className="note">Loading the 28 questions…</p>;
  const q = data.find((x) => x.id === sel) ?? data[0];
  const o = outcome(q);
  const cited = new Set([...q.answer.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]));

  const pick = (id: string) => { setSel(id); setOpen(null); history.replaceState(null, "", `#${id}`); };

  return (
    <div className="explorer">
      <div className="ex-side">
        <div className="seg" role="group" aria-label="Show">
          {FILTERS.map(([k, label]) => (
            <button key={k} type="button" className={filter === k ? "on" : undefined} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
        <ul className="ex-list">
          {list.map((x) => {
            const ox = outcome(x);
            return (
              <li key={x.id}>
                <button type="button" className={`ex-item${x.id === q.id ? " on" : ""}`} aria-current={x.id === q.id ? "true" : undefined} onClick={() => pick(x.id)}>
                  <span className={`dot o-${ox.key}`} aria-hidden="true" />
                  <span className="ex-qt">{x.question}</span>
                  <span className="sr">{ox.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <article className="ex-main" aria-live="polite">
        <p className={`outcome o-${o.key}`}><span className={`dot o-${o.key}`} aria-hidden="true" />{o.text}</p>
        <h2 className="ex-title">{q.question}</h2>
        <dl className="ex-facts">
          <div><dt>Answer</dt><dd className="ex-answer">{q.answer === "NO_ANSWER" ? "NO_ANSWER" : <CitedText text={q.answer} prefix="ex" />}</dd></div>
          <div><dt>Gold answer</dt><dd>{q.answerable ? q.gold : "None: the documents don't contain it."}</dd></div>
          {q.judge_rationale && (
            <div><dt>Judge model</dt><dd>
              {q.claims_supported} of {q.claims_total} claims supported, relevance {q.relevance} of 5, {q.correct ? "correct" : "not correct"} against the gold answer. &ldquo;{q.judge_rationale}&rdquo;
            </dd></div>
          )}
          <div><dt>Best match</dt><dd>cosine similarity {q.top_score.toFixed(3)} (the refusal threshold is 0.60)</dd></div>
          <div><dt>Time</dt><dd>embed {f(q.latency_ms.embed_ms)}, search {f(q.latency_ms.retrieve_ms)}, model {f(q.latency_ms.llm_ms)}; {q.tokens.total.toLocaleString("en-US")} tokens</dd></div>
        </dl>
        {q.answerable && q.evidence.length > 0 && (
          <p className="ex-ev">Labelled evidence: <mark className="ev static">{q.evidence[0].quote}</mark></p>
        )}
        <h3 className="ex-h">The five passages the model read</h3>
        <ol className="ranks">
          {q.passages.map((p) => {
            const isOpen = open === p.n;
            return (
              <li key={p.n} id={`ex-p${p.n}`} className={`rk${cited.has(p.n) ? " cited" : ""}`}>
                <span className="rk-n" aria-label={`Rank ${p.n}`}>{p.n}</span>
                <div className="rk-main">
                  <span className="rk-src">
                    {p.title}{p.page ? `, page ${p.page}` : ""}
                    {cited.has(p.n) && <b className="tag-cited">cited</b>}
                    {p.evidence.length > 0 && <b className="tag-ev">has the evidence</b>}
                  </span>
                  {isOpen ? <PassageText p={p} /> : <PassageText p={p} around={140} />}
                  <button type="button" className="linkish" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.n)}>
                    {isOpen ? "Show less" : `Show the whole passage (${p.text.length.toLocaleString("en-US")} characters)`}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        {q.call_id && <p className="source">Call <code>{q.call_id}</code> in <code>logs/llm_calls.jsonl</code> holds the full prompt and raw response.</p>}
      </article>
    </div>
  );
}
