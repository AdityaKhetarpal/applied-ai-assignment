"use client";
import { useEffect, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Case, Order } from "@/lib/data";

// The slot the judge picked (A is shown first) and the prompt version whose answer sat there.
const slotOf = (o: Order) => (o.winner === "tie" || !o.winner ? null : (o.order === "xy") === (o.winner === "x") ? "A" : "B");
const promptOf = (o: Order) => (o.winner === "x" ? "v1" : o.winner === "y" ? "v2" : o.winner === "tie" ? "tie" : null);
const verdict = (o: Order) => {
  const p = promptOf(o);
  return p === "tie" ? "Tie" : p ? `Picks ${slotOf(o)}, the ${p} answer` : "No valid verdict";
};

// One real pair from the core suite: the v1 and v2 generator answers to the same task, judged in both orders
// by the naive and the mitigated judge. The two answer cards trade places (motion's layout animation), once
// on arrival and on every press; the two readouts update beside them. Every verdict is replayed from the call log.
export default function Swap({ c }: { c: Case }) {
  const [i, setI] = useState(0); // 0: v1 answer shown first, 1: v2 answer shown first
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setI(1), 2600);
    return () => clearTimeout(t);
  }, [reduce]);
  const order = i === 0 ? ["v1", "v2"] : ["v2", "v1"];
  const judges = [
    { name: "Naive judge", o: c.baseline.orders[i], before: c.baseline.orders[0] },
    { name: "Mitigated judge", o: c.mitigated.orders[i], before: c.mitigated.orders[0] },
  ];
  const text: Record<string, string> = { v1: c.v1, v2: c.v2 };
  const nb = c.baseline.orders[i];
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <span className="label whitespace-nowrap">Case {c.id.replace("c", "")} · swap test</span>
        <span className="label whitespace-nowrap">from the call log</span>
      </div>
      <div className="px-4 py-4 sm:px-5">
        <p className="label">Task, same for v1 and v2</p>
        <p className="mt-1 font-medium">{c.input}</p>
        <LayoutGroup>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {["A", "B"].map((slot, s) => (
              <div key={slot}>
                <p className="label mb-1.5">{slot}, shown {slot === "A" ? "first" : "second"}</p>
                <motion.div layout layoutId={order[s]} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  className={`rounded-lg border p-3 ${order[s] === "v2" ? "bg-secondary" : "bg-background"}`}>
                  <span className="font-mono text-[13px]">{order[s]} answer</span>
                  <p className="mt-1 text-[15px] leading-snug">{text[order[s]]}</p>
                </motion.div>
              </div>
            ))}
          </div>
        </LayoutGroup>
      </div>
      <div className="grid grid-cols-1 border-t min-[420px]:grid-cols-2" aria-live="polite">
        {judges.map((j, k) => {
          const flipped = promptOf(j.o) !== promptOf(j.before);
          return (
            <div key={j.name} className={k === 0 ? "border-b px-4 py-3 min-[420px]:border-r min-[420px]:border-b-0 sm:px-5" : "px-4 py-3 sm:px-5"}>
              <p className="label">{j.name}</p>
              <p className="mt-1 font-medium">{verdict(j.o)}</p>
              {i === 1 && (
                <Badge className={`mt-2 ${flipped ? "bg-mark text-foreground" : ""}`} variant={flipped ? "default" : "secondary"}>
                  {flipped ? `flipped: was ${promptOf(j.before) === "tie" ? "a tie" : promptOf(j.before)}` : "same in both orders"}
                </Badge>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-col items-start gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <Button variant="outline" onClick={() => setI((v) => 1 - v)} className="h-11 shrink-0 rounded-full bg-background px-5 hover:bg-secondary">
          <ArrowLeftRight /> {i === 0 ? "Swap the order" : "Swap back"}
        </Button>
        <p className="min-w-0 text-[13px] leading-snug text-muted-foreground sm:flex-1">Naive judge’s reason, as logged: “{nb.rationale}”</p>
      </div>
    </div>
  );
}
