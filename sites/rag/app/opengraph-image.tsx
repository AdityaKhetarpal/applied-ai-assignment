import { ImageResponse } from "next/og";

// The share card for LinkedIn, X and chat previews, in the line-map style: white ground, black type,
// the green line with its stations and the red branch line that ends at a refusal.
export const alt = "Cost-efficient RAG on self-hosted LanceDB: every question takes the same line. 23 of 25 answered right with a citation for every sentence; all 3 unanswerable questions refused.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STOPS = [
  { x: 120, name: "Question" },
  { x: 410, name: "Retrieve" },
  { x: 700, name: "Answer" },
  { x: 1000, name: "Cited", end: true },
];

export default function OG() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#ffffff", color: "#141414", padding: "64px 72px 0", position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 26, color: "#565653", letterSpacing: 2 }}>COST-EFFICIENT RAG · ADITYA KHETARPAL</div>
        <div style={{ display: "flex", fontSize: 74, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2, marginTop: 26, width: 900 }}>Every question takes the same line</div>
        <div style={{ display: "flex", fontSize: 30, marginTop: 20 }}>23 of 25 answered right, a citation for every sentence. All 3 it couldn’t answer: refused.</div>
        <svg width="1200" height="230" viewBox="0 0 1200 230" style={{ position: "absolute", left: 0, bottom: 0 }}>
          <line x1="120" y1="86" x2="1000" y2="86" stroke="#00985f" strokeWidth="16" strokeLinecap="round" />
          <path d="M410 86 V146 q0 30 30 30 H560" fill="none" stroke="#e2342c" strokeWidth="11" strokeLinecap="round" />
          <rect x="552" y="162" width="28" height="28" rx="4" fill="#ffffff" stroke="#e2342c" strokeWidth="7" />
          {STOPS.map((s) => <circle key={s.name} cx={s.x} cy="86" r={s.end ? 24 : 17} fill="#ffffff" stroke="#141414" strokeWidth={s.end ? 9 : 7} />)}
        </svg>
        <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: 1200, height: 230 }}>
          {STOPS.map((s) => (
            <div key={s.name} style={{ display: "flex", position: "absolute", left: s.x - 100, top: 10, width: 200, justifyContent: "center", fontSize: 24, fontWeight: 700 }}>{s.name}</div>
          ))}
          <div style={{ display: "flex", position: "absolute", left: 596, top: 158, fontSize: 24, color: "#b8261f", fontWeight: 700 }}>Refused · 3 of 3</div>
          <div style={{ display: "flex", position: "absolute", right: 72, top: 154, fontSize: 22, color: "#565653" }}>cost-efficient-rag.vercel.app</div>
        </div>
      </div>
    ),
    size,
  );
}
