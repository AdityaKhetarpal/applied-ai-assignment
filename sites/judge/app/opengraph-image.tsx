import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// The share card for LinkedIn, X and chat previews: the instrument panel's grey, black type, one orange needle.
export const alt = "An LLM judge, tested for its own biases: swapping the answer order flipped 15 of 30 verdicts; judged in both orders, no final verdict depends on order.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (w: 400 | 700) => readFile(join(process.cwd(), `node_modules/@fontsource/space-mono/files/space-mono-latin-${w}-normal.woff`));

// the dial, drawn to the site's own geometry: 240° arc, needle on the naive judge's 50% flip rate
const CX = 150, CY = 140, R = 110;
const pt = (deg: number, r = R) => [CX + r * Math.sin((deg * Math.PI) / 180), CY - r * Math.cos((deg * Math.PI) / 180)];
const [lx, ly] = pt(-120), [rx, ry] = pt(120), [nx, ny] = pt(0, R - 14), [ix, iy] = pt(-120, R - 22);

export default async function OG() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#e3e3df", color: "#111111", fontFamily: "Space Mono", padding: 64 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 660, marginRight: 40 }}>
          <div style={{ display: "flex", fontSize: 26, color: "#55554f" }}>LLM-as-judge · bias audit · 30-pair suite</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 60, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>An LLM judge, tested for its own biases</div>
            <div style={{ display: "flex", fontSize: 26, lineHeight: 1.4, marginTop: 28 }}>Swapping the answer order flipped 15 of 30 verdicts. Judged in both orders, no final verdict depends on order.</div>
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "#55554f" }}>Aditya Khetarpal · llm-judge-bias.vercel.app</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", background: "#f2f2ef", borderRadius: 28, border: "2px solid #c4c4be", padding: "36px 28px 28px" }}>
            <svg width="300" height="230" viewBox="0 0 300 230">
              <path d={`M${lx} ${ly} A${R} ${R} 0 1 1 ${rx} ${ry}`} fill="none" stroke="#c4c4be" strokeWidth="20" strokeLinecap="round" />
              <line x1={CX} y1={CY} x2={ix} y2={iy} stroke="#55554f" strokeWidth="4" strokeDasharray="8 8" />
              <line x1={CX} y1={CY} x2={nx} y2={ny} stroke="#ff5a1f" strokeWidth="9" strokeLinecap="round" />
              <circle cx={CX} cy={CY} r="14" fill="#111111" />
            </svg>
            <div style={{ display: "flex", fontSize: 44, fontWeight: 700, marginTop: 4 }}>50.0%</div>
            <div style={{ display: "flex", fontSize: 20, color: "#55554f", marginTop: 6 }}>naive judge: order flips</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Space Mono", data: await font(400), weight: 400 }, { name: "Space Mono", data: await font(700), weight: 700 }] },
  );
}
