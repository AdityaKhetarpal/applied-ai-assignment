"use client";
import { useEffect, useState } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { Case, Order } from "@/lib/data";

const slotOf = (o: Order) => (o.winner === "tie" || !o.winner ? null : (o.order === "xy") === (o.winner === "x") ? "A" : "B");
const promptOf = (o: Order) => (o.winner === "x" ? "v1" : o.winner === "y" ? "v2" : null);

// One real pair from the suite, shown to both judges in both orders. The two answer cards trade places
// (motion's layout animation), once on arrival and on every press; the two readouts update beside them.
export default function Swap({ c }: { c: Case }) {
  const [i, setI] = useState(0); // 0: v1 shown first, 1: v2 shown first
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const t = setTimeout(() => setI(1), 2600);
    return () => clearTimeout(t);
  }, [reduce]);
  const order = i === 0 ? ["v1", "v2"] : ["v2", "v1"];
  const nb = c.baseline.orders[i], fx = c.mitigated.orders[i];
  const changed = i === 1 && promptOf(nb) !== promptOf(c.baseline.orders[0]);
  const text: Record<string, string> = { v1: c.v1, v2: c.v2 };
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <span className="label">Case {c.id.replace("c", "")} · swap test</span>
        <span className="flex items-center gap-2 font-mono text-[13px]"><span className="size-2 rounded-full bg-mark motion-safe:animate-pulse" aria-hidden="true" />live</span>
      </div>
      <div className="px-4 py-4 sm:px-5">
        <p className="label">Task given to both prompts</p>
        <p className="mt-1 font-medium">{c.input}</p>
        <LayoutGroup>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {["A", "B"].map((slot, s) => (
              <div key={slot}>
                <p className="label mb-1.5">Answer {slot}, {slot === "A" ? "first" : "second"}</p>
                <motion.div layout layoutId={order[s]} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                  className={`rounded-lg border p-3 ${order[s] === "v2" ? "bg-secondary" : "bg-background"}`}>
                  <span className="font-mono text-[13px]">Prompt {order[s]}</span>
                  <p className="mt-1 text-[15px] leading-snug">{text[order[s]]}</p>
                </motion.div>
              </div>
            ))}
          </div>
        </LayoutGroup>
      </div>
      <div className="grid grid-cols-1 border-t min-[420px]:grid-cols-2" aria-live="polite">
        <div className="border-b px-4 py-3 min-[420px]:border-r min-[420px]:border-b-0 sm:px-5">
          <p className="label">Naive judge</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-medium">Picks answer {slotOf(nb)}
            {i === 1 && <Badge className={changed ? "bg-mark text-foreground" : ""} variant={changed ? "default" : "secondary"}>{changed ? "verdict changed" : "same verdict"}</Badge>}
          </p>
        </div>
        <div className="px-4 py-3 sm:px-5">
          <p className="label">Fixed judge</p>
          <p className="mt-1 flex flex-wrap items-center gap-2 font-medium">{fx.winner === "tie" ? "Calls it a tie" : `Picks answer ${slotOf(fx)}`}
            {i === 1 && <Badge variant="secondary">same verdict</Badge>}
          </p>
        </div>
      </div>
      <div className="flex flex-col items-start gap-3 border-t px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <Button variant="outline" onClick={() => setI((v) => 1 - v)} className="h-11 rounded-full bg-background px-5 hover:bg-secondary">
          <ArrowLeftRight /> {i === 0 ? "Swap the order" : "Swap back"}
        </Button>
        <p className="min-w-0 text-[13px] leading-snug text-muted-foreground sm:flex-1">Naive judge’s reason: “{nb.rationale}”</p>
      </div>
    </div>
  );
}
