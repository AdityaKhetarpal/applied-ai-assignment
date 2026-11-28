"use client";
import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { pct } from "@/lib/data";

export type Bias = { label: string; fix: string; before: number; after: number; ideal: number };

// One dial per bias, 0% at the left stop and 100% at the right. The orange needle reads the chosen judge;
// the dashed line marks the unbiased value. The switch moves every needle together.
function Dial({ b, v }: { b: Bias; v: number }) {
  const a = -120 + v * 240, ai = -120 + b.ideal * 240;
  return (
    <figure className="flex flex-col p-3 sm:p-5" role="img" aria-label={`${b.label}: ${pct(v)}; unbiased ${pct(b.ideal, 0)}`}>
      <svg viewBox="0 0 120 80" className="mx-auto w-full max-w-[150px] sm:max-w-[200px]" aria-hidden="true">
        <path d="M14 70 A48 48 0 1 1 106 70" fill="none" stroke="var(--border)" strokeWidth="8" strokeLinecap="round" />
        <text x="9" y="80" fontSize="8" fill="var(--muted-foreground)" fontFamily="var(--font-mono)">0</text>
        <text x="103" y="80" fontSize="8" fill="var(--muted-foreground)" fontFamily="var(--font-mono)">100</text>
        <line x1="60" y1="58" x2="60" y2="18" stroke="var(--muted-foreground)" strokeWidth="1.6" strokeDasharray="3 3" transform={`rotate(${ai} 60 58)`} />
        <g style={{ transform: `rotate(${a}deg)`, transformOrigin: "60px 58px", transition: "transform .8s cubic-bezier(.22,1,.36,1)" }}>
          <line x1="60" y1="58" x2="60" y2="14" stroke="var(--mark)" strokeWidth="3.2" strokeLinecap="round" />
        </g>
        <circle cx="60" cy="58" r="5.5" fill="var(--foreground)" />
      </svg>
      <figcaption className="mt-2">
        <span className="block font-mono text-[20px] leading-none tabular sm:text-[22px]">{pct(v)}</span>
        <span className="mt-2 block text-sm leading-snug">{b.label}</span>
        <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{b.fix}</span>
      </figcaption>
    </figure>
  );
}

export default function BiasMeters({ biases }: { biases: Bias[] }) {
  const [mode, setMode] = useState<"naive" | "fixed">("naive");
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="label">Dashed line: the unbiased value</p>
        <div className="w-full sm:w-auto">
          <p className="label mb-2" id="judge-switch">Judge</p>
          <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as "naive" | "fixed")} variant="outline"
            aria-labelledby="judge-switch" className="w-full rounded-full bg-card sm:w-auto">
            <ToggleGroupItem value="naive" className="h-11 flex-1 px-6 hover:bg-secondary data-[spacing=0]:first:rounded-l-full data-[state=on]:bg-foreground data-[state=on]:text-background sm:flex-none">Naive</ToggleGroupItem>
            <ToggleGroupItem value="fixed" className="h-11 flex-1 px-6 hover:bg-secondary data-[spacing=0]:last:rounded-r-full data-[state=on]:bg-mark data-[state=on]:text-foreground sm:flex-none">Fixed</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-5 [&>*]:bg-card [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1">
        {biases.map((b) => <Dial key={b.label} b={b} v={mode === "naive" ? b.before : b.after} />)}
      </div>
      <p className="mt-3 text-sm text-muted-foreground" aria-live="polite">
        Showing the {mode} judge. {mode === "fixed" ? "In final verdicts the order flip is 0%: the 2 pairs whose orders disagreed were scored as ties." : "Switch to Fixed to see each bias after its fix."}
      </p>
    </div>
  );
}
