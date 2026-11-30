// The hero background: faint green lines drifting slowly sideways, with one bold line through the middle
// (the same green line as the line map). Plain SVG and CSS, no library.
// Each path is two screen-widths long and moves left by exactly half its length, so the loop is seamless.
// Motion stops when the visitor asks for reduced motion (see .drift in globals.css).

const ROWS = 12; // number of lines
const BOLD = 6; // the one full-colour line
const W = 2560; // path length in SVG units: two copies of a 1280-wide pattern
const H = 600;

function wave(i: number) {
  const y = 50 + i * ((H - 100) / (ROWS - 1)); // spread the lines evenly down the box
  const amp = 8 + (i % 4) * 4; // how tall each wave is
  const perScreen = [4, 3, 5][i % 3]; // whole waves per 1280 units, so both halves match
  const half = 1280 / perScreen / 2; // half a wavelength
  // One quadratic curve for the first half-wave, then "T" repeats it, flipping up and down each time
  let d = `M0 ${y} Q${(half / 2).toFixed(0)} ${y - 2 * amp} ${half.toFixed(0)} ${y}`;
  for (let k = 2; k <= W / half; k++) d += ` T${(half * k).toFixed(0)} ${y}`;
  return d;
}

export default function DriftLines() {
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-y-0 left-0 h-full w-[200%]">
      {Array.from({ length: ROWS }, (_, i) => (
        <path key={i} d={wave(i)} className="drift" fill="none" stroke="var(--mark)" strokeLinecap="round" vectorEffect="non-scaling-stroke"
          strokeOpacity={i === BOLD ? 1 : 0.16} strokeWidth={i === BOLD ? 10 : 2}
          style={{ animationDuration: `${18 + (i % 5) * 6}s` }} />
      ))}
    </svg>
  );
}
