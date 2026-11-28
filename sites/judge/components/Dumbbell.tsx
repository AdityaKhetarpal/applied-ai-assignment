import { pct } from "@/lib/data";

export type Row = { label: string; fix: string; before: number; after: number; ideal: number; note?: string };

// Before (naive judge) and after (fixed judge) on one 0-100% scale per bias, with the unbiased value marked.
export default function Dumbbell({ rows }: { rows: Row[] }) {
  return (
    <figure className="db">
      <div className="db-key" aria-hidden="true">
        <span><i className="k-before" /> Naive judge</span>
        <span><i className="k-after" /> Fixed judge</span>
        <span><i className="k-ideal" /> Unbiased value</span>
      </div>
      <ul className="db-rows">
        {rows.map((r) => {
          const lo = Math.min(r.before, r.after), hi = Math.max(r.before, r.after);
          return (
            <li key={r.label} className="db-row">
              <div className="db-text">
                <span className="db-label">{r.label}</span>
                <span className="db-fix">{r.fix}</span>
              </div>
              <div className="db-plot" role="img" aria-label={`${r.label}: naive judge ${pct(r.before)}, fixed judge ${pct(r.after)}, unbiased value ${pct(r.ideal, 0)}`}>
                <span className="db-axis" />
                <span className="db-ideal" style={{ left: `${r.ideal * 100}%` }} />
                <span className="db-bar" style={{ left: `${lo * 100}%`, width: `${(hi - lo) * 100}%` }} />
                <span className="db-dot before" style={{ left: `${r.before * 100}%` }} />
                <span className="db-dot after" style={{ left: `${r.after * 100}%` }} />
              </div>
              <div className="db-vals">
                <span className="before-t">{pct(r.before)}</span>
                <span className="after-t">{pct(r.after)}</span>
              </div>
              {r.note && <p className="db-note">{r.note}</p>}
            </li>
          );
        })}
      </ul>
      <div className="db-scale" aria-hidden="true"><span /><div><span>0%</span><span>50%</span><span>100%</span></div><span /></div>
    </figure>
  );
}
