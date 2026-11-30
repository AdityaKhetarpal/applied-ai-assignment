"use client";
import { useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BlurFade } from "@/components/magicui/blur-fade";

export type Station = { name: string; sub: string; t?: string; end?: boolean; branch?: { label: string; n: string; empty?: boolean } };

const noop = () => () => {};

// The pipeline as a transit line. Desktop: one horizontal line with branch lines dropping to their termini.
// Phones and tablets: the line runs down the page, like the line diagram over a train door.
export default function LineMap({ stations, label }: { stations: Station[]; label: string }) {
  const reduce = useReducedMotion();
  // The moving train is added only after the page loads in the browser, so the server HTML and the first browser
  // render match even when the visitor has reduced motion turned on.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const W = 1040, Y = 70, x0 = 30, x1 = W - 30;
  const step = (x1 - x0) / (stations.length - 1);
  return (
    <figure aria-label={label}>
      <div className="hidden lg:block">
        <svg viewBox={`0 0 ${W} 290`} className="w-full overflow-visible" role="img" aria-label={label}>
          <line x1={x0} y1={Y} x2={x1} y2={Y} stroke="var(--mark)" strokeWidth="12" strokeLinecap="round" />
          {mounted && !reduce && (
            <motion.rect y={Y - 7} width="34" height="14" rx="7" fill="var(--foreground)"
              initial={{ x: x0 - 17 }} animate={{ x: [x0 - 17, x1 - 17] }} transition={{ duration: 6, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" }} />
          )}
          {stations.map((s, i) => {
            const x = x0 + i * step;
            const anchor = i === 0 ? "start" : i === stations.length - 1 ? "end" : "middle";
            const big = s.end || i === 0;
            return (
              <g key={s.name}>
                {s.branch && (
                  <>
                    <path d={`M${x} ${Y} V${Y + 104} q0 26 26 26 H${x + 70}`} fill="none" stroke="var(--branch)" strokeWidth="8" strokeLinecap="round" />
                    <rect x={x + 62} y={Y + 120} width="20" height="20" rx="3" fill="#fff" stroke="var(--branch)" strokeWidth="5" />
                    <text x={x + 92} y={Y + 128} className="tabular fill-foreground text-[16px] font-bold">{s.branch.n}</text>
                    {wrap(s.branch.label, 20).map((l, k) => (
                      <text key={k} x={x + 92} y={Y + 149 + k * 18} className="fill-[var(--muted-foreground)] text-[13.5px]">{l}</text>
                    ))}
                  </>
                )}
                <circle cx={x} cy={Y} r={big ? 17 : 13} fill="#fff" stroke="var(--foreground)" strokeWidth={big ? 7 : 5} />
                <text x={x} y={Y - 34} textAnchor={anchor} className="fill-foreground text-[17px] font-bold">{s.name}</text>
                <text x={s.branch ? x - 22 : x} y={Y + 44} textAnchor={s.branch ? "end" : anchor} className="fill-[var(--muted-foreground)] text-[13.5px]">{s.sub}</text>
                {s.t && <text x={s.branch ? x - 22 : x} y={Y + 65} textAnchor={s.branch ? "end" : anchor} className="tabular fill-foreground text-[15px] font-bold">{s.t}</text>}
              </g>
            );
          })}
        </svg>
      </div>

      <ol className="lg:hidden">
        {stations.map((s, i) => {
          const last = i === stations.length - 1;
          const big = s.end || i === 0;
          return (
            <li key={s.name} className={`relative grid grid-cols-[40px_1fr_auto] gap-x-3 ${last ? "" : "pb-7"}`}>
              {!last && <span aria-hidden className="absolute top-4 bottom-0 left-[17px] w-[6px] bg-mark" />}
              <span aria-hidden className={`relative z-10 mt-0.5 justify-self-center rounded-full border-foreground bg-white ${big ? "size-[28px] border-[6px]" : "size-[24px] border-[5px]"}`} />
              <BlurFade delay={0.06 * i} inView>
                <p className="text-[18px] font-bold leading-tight">{s.name}</p>
                <p className="text-[14px] text-muted-foreground">{s.sub}</p>
                {s.branch && (
                  <p className="mt-2 flex items-start gap-2.5 text-[14px]">
                    <span aria-hidden className="mt-[8px] h-[5px] w-6 shrink-0 rounded-full bg-branch" />
                    <span><b className="tabular">{s.branch.n}</b> ⋅ {s.branch.label}</span>
                  </p>
                )}
              </BlurFade>
              <span className="tabular pt-0.5 text-[15px] font-bold">{s.t}</span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

function wrap(t: string, n: number) {
  const out: string[] = [];
  let line = "";
  for (const w of t.split(" ")) {
    if ((line + " " + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + " " + w).trim();
  }
  if (line) out.push(line);
  return out;
}
