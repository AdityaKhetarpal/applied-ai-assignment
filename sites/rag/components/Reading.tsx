"use client";
import { useEffect, useRef } from "react";
import PassageText, { CitedText } from "./PassageText";
import type { Question } from "@/lib/data";

const f = (x: number) => (x >= 100 ? `${Math.round(x).toLocaleString("en-US")} ms` : `${x.toFixed(1)} ms`);

// One real question as it ran: the five passages retrieval handed the model, in rank order, then the cited answer.
// The only orchestrated animation on the site: the passages arrive in rank order, then the evidence is highlighted.
export default function Reading({ q, nChunks }: { q: Question; nChunks: number }) {
  const ref = useRef<HTMLElement>(null);
  const cited = Number(/\[(\d+)\]/.exec(q.answer)?.[1] ?? 0);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let alive = true;
    import("gsap").then(({ gsap }) => {
      if (!alive) return;
      const items = el.querySelectorAll(".rk");
      const marks = el.querySelectorAll(".rk.cited mark.ev");
      gsap.set(marks, { backgroundSize: "0% 100%" });
      const tl = gsap.timeline({ delay: 0.3 });
      tl.from(items, { opacity: 0, x: -14, duration: 0.4, stagger: 0.12, ease: "power2.out" })
        .from(el.querySelector(".desk-a"), { opacity: 0, y: 8, duration: 0.4, ease: "power2.out" }, "+=0.1")
        .to(marks, { backgroundSize: "100% 100%", duration: 0.7, ease: "power1.inOut" }, "-=0.1");
    });
    return () => { alive = false; };
  }, []);

  return (
    <figure className="desk" ref={ref} aria-label="One question from the evaluation, as it ran">
      <div className="desk-q">
        <span className="lbl">Question {q.id.replace("q", "")} of the evaluation</span>
        <p className="desk-qt">{q.question}</p>
        <p className="desk-time">
          Embedding the question took {f(q.latency_ms.embed_ms)}, searching {nChunks} passages {f(q.latency_ms.retrieve_ms)}, and
          writing the answer {f(q.latency_ms.llm_ms)}.
        </p>
      </div>
      <div className="desk-body">
        <ol className="ranks" aria-label="The five passages retrieval returned, best match first">
          {q.passages.map((p) => (
            <li key={p.n} id={`hero-p${p.n}`} className={`rk${p.n === cited ? " cited" : ""}`}>
              <span className="rk-n" aria-label={`Rank ${p.n}`}>{p.n}</span>
              <div className="rk-main">
                <span className="rk-src">{p.title}{p.page ? `, page ${p.page}` : ""}{p.n === cited && <b className="tag-cited">cited</b>}</span>
                {p.n === cited ? <PassageText p={p} around={170} /> : <p className="ptext clip">{p.text.slice(0, 160)}</p>}
              </div>
            </li>
          ))}
        </ol>
        <div className="desk-a">
          <span className="lbl">Answer</span>
          <p className="desk-at"><CitedText text={q.answer} prefix="hero" active={cited} /></p>
          <p className="desk-check">
            The judge model found {q.claims_supported} of {q.claims_total} claims supported by the cited passage. Gold answer: &ldquo;{q.gold}&rdquo;.
          </p>
        </div>
      </div>
    </figure>
  );
}
