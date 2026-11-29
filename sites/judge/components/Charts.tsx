import { S } from "@/lib/data";

// Small charts drawn as SVG with percentage geometry, so marks scale with their box while labels keep their size.
const p = (v: number) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(2)}%`;

// Self-preference: each judge's score gap (Qwen's answers minus GPT-OSS's, out of 5) with its 95% interval.
export function Interval() {
  const J = S.self_enhancement_hard.judges;
  const rows = [{ name: "Qwen judge", j: J.qwen_judge }, { name: "GPT-OSS 20B judge", j: J.gptoss20b_judge }];
  const LO = -0.5, HI = 1.1, f = (v: number) => (v - LO) / (HI - LO);
  const sign = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
  return (
    <svg className="block h-[140px] w-full overflow-visible" role="img"
      aria-label={rows.map((r) => `${r.name}: ${sign(r.j.qwen_minus_gptoss)}, 95% interval ${r.j.qwen_minus_gptoss_95ci[0].toFixed(2)} to ${r.j.qwen_minus_gptoss_95ci[1].toFixed(2)}`).join("; ")}>
      {rows.map((r, i) => {
        const y = 30 + i * 62, [a, b] = r.j.qwen_minus_gptoss_95ci;
        return (
          <g key={r.name}>
            <text x="0" y={y - 10} fontSize="14" fill="currentColor">{r.name}</text>
            <text x="100%" y={y - 10} fontSize="15" fill="currentColor" textAnchor="end" fontFamily="var(--font-mono)">{sign(r.j.qwen_minus_gptoss)}</text>
            <rect x={p(f(0))} y={y - 2} width="1.5" height="22" fill="var(--muted-foreground)" />
            <rect x={p(f(a))} y={y + 6} width={p(f(b) - f(a))} height="6" rx="3" fill="var(--border)" />
            <circle cx={p(f(r.j.qwen_minus_gptoss))} cy={y + 9} r="7" fill={i === 0 ? "var(--mark)" : "currentColor"} />
          </g>
        );
      })}
      <text x={p(f(0))} y="136" fontSize="12" fill="var(--muted-foreground)" textAnchor="middle" fontFamily="var(--font-mono)">0</text>
      <rect x={p(f(1))} y="112" width="1.5" height="8" fill="var(--muted-foreground)" />
      <text x={p(f(1))} y="136" fontSize="12" fill="var(--muted-foreground)" textAnchor="end" fontFamily="var(--font-mono)">+1 point</text>
    </svg>
  );
}

// The A/B's 30 pairs as each judge called them: v1 wins, v2 wins, ties.
export function Outcomes() {
  const B = S.baseline_position, M = S.ab.summary;
  const rows = [{ name: "Naive judge", v1: B.wins_v1, v2: B.wins_v2, tie: B.ties }, { name: "Mitigated judge", v1: M.wins_v1, v2: M.wins_v2, tie: M.ties }];
  return (
    <div>
      <svg className="block h-[200px] w-full overflow-visible" role="img"
        aria-label={rows.map((r) => `${r.name}: v1 won ${r.v1}, v2 won ${r.v2}, ties ${r.tie}, of 30 pairs`).join("; ")}>
        {rows.map((r, i) => {
          const y = 20 + i * 96, n = r.v1 + r.v2 + r.tie, a = r.v1 / n, b = r.v2 / n;
          return (
            <g key={r.name}>
              <text x="0" y={y} fontSize="14" fill="currentColor">{r.name}</text>
              <text x="100%" y={y} fontSize="13" fill="var(--muted-foreground)" textAnchor="end" fontFamily="var(--font-mono)">v1 {r.v1} · v2 {r.v2} · tie {r.tie}</text>
              <rect x="0" y={y + 14} width="100%" height="38" rx="8" fill="var(--secondary)" />
              <rect x="0" y={y + 14} width={p(a)} height="38" rx="8" fill="var(--foreground)" />
              {b > 0 && <rect x={p(a)} y={y + 14} width={p(b)} height="38" fill="var(--mark)" />}
            </g>
          );
        })}
      </svg>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted-foreground" aria-hidden="true">
        <li className="flex items-center gap-2"><span className="size-3 rounded-sm bg-foreground" />v1 won</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded-sm bg-mark" />v2 won</li>
        <li className="flex items-center gap-2"><span className="size-3 rounded-sm bg-secondary ring-1 ring-border" />tie</li>
      </ul>
    </div>
  );
}
