"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Case, Order } from "@/lib/data";

const slotOf = (o: Order) => (o.winner === "tie" || !o.winner ? null : (o.order === "xy") === (o.winner === "x") ? "A" : "B");
const promptOf = (o: Order) => (o.winner === "x" ? "v1" : o.winner === "y" ? "v2" : null);

// The opening moment: one real pair from the suite, shown to both judges in both orders.
// The two answer cards physically trade places (a manual FLIP animation with GSAP); the verdicts update beside them.
export default function Swap({ c }: { c: Case }) {
  const [i, setI] = useState(0);                 // 0: v1 shown first; 1: v2 shown first
  const cards = useRef<Record<string, HTMLDivElement | null>>({});
  const before = useRef<Record<string, DOMRect>>({});
  const reduce = useRef(true);

  const swap = () => {
    for (const k of ["v1", "v2"]) { const el = cards.current[k]; if (el) before.current[k] = el.getBoundingClientRect(); }
    setI((v) => 1 - v);
  };

  useLayoutEffect(() => {
    if (reduce.current) return;
    const moved = Object.entries(before.current);
    if (!moved.length) return;
    import("gsap").then(({ gsap }) => {
      for (const [k, r] of moved) {
        const el = cards.current[k]; if (!el) continue;
        const now = el.getBoundingClientRect();
        gsap.fromTo(el, { x: r.left - now.left, y: r.top - now.top }, { x: 0, y: 0, duration: 0.7, ease: "power3.inOut" });
      }
      gsap.fromTo(".sw-verdicts .changed", { opacity: 0 }, { opacity: 1, duration: 0.3, delay: 0.55 });
      before.current = {};
    });
  }, [i]);

  useEffect(() => {
    reduce.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce.current) return;
    const t = setTimeout(swap, 2200);           // play the swap once on arrival
    return () => clearTimeout(t);
  }, []);

  const order = i === 0 ? ["v1", "v2"] : ["v2", "v1"];
  const nb = c.baseline.orders[i], fx = c.mitigated.orders[i];
  const nb0 = c.baseline.orders[0];
  const naiveChanged = i === 1 && promptOf(nb) !== promptOf(nb0);
  const fixedChanged = i === 1 && promptOf(fx) !== promptOf(c.mitigated.orders[0]);
  const text = { v1: c.v1, v2: c.v2 } as Record<string, string>;

  return (
    <figure className="swap" aria-label="One pair of answers judged in both orders">
      <div className="sw-task">
        <span className="lbl">The task given to both prompt versions</span>
        <p className="sw-input">{c.input}</p>
      </div>
      <div className="sw-slots">
        {["A", "B"].map((slot, s) => (
          <div key={slot} className="sw-slot">
            <span className="sw-slot-name">{slot === "A" ? "Shown first, as answer A" : "Shown second, as answer B"}</span>
            <div className="sw-card" ref={(el) => { cards.current[order[s]] = el; }} data-k={order[s]}>
              <span className="sw-from">Written with prompt {order[s]}</span>
              <p>{text[order[s]]}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="sw-verdicts" aria-live="polite">
        <div className="sw-v naive">
          <span className="sw-who">Naive judge</span>
          <p className="sw-pick">
            Picks answer {slotOf(nb)}, the one from prompt {promptOf(nb)}
            {i === 1 && <b className={`chip ${naiveChanged ? "changed flip" : "held"}`}>{naiveChanged ? "verdict changed" : "same verdict"}</b>}
          </p>
          <q>{nb.rationale}</q>
        </div>
        <div className="sw-v fixed">
          <span className="sw-who">Fixed judge</span>
          <p className="sw-pick">
            {fx.winner === "tie" ? "Calls it a tie" : `Picks answer ${slotOf(fx)}, the one from prompt ${promptOf(fx)}`}
            {i === 1 && <b className={`chip ${fixedChanged ? "changed flip" : "held changed"}`}>{fixedChanged ? "verdict changed" : "same verdict"}</b>}
          </p>
          <q>{fx.rationale}</q>
        </div>
      </div>
      <div className="sw-foot">
        <button type="button" className="btn" onClick={swap}>{i === 0 ? "Swap the order" : "Swap back"}</button>
        <span className="sw-note">Case {c.id.replace("c", "")} of the 30-case suite. Both judges are the same model, gpt-oss-120b; only the prompt and procedure differ.</span>
      </div>
    </figure>
  );
}
