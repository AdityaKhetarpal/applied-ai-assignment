"use client";
import { useEffect, useRef } from "react";

type VantaEffect = { destroy: () => void };
declare global {
  interface Window { THREE?: unknown; VANTA?: Record<string, (o: Record<string, unknown>) => VantaEffect> }
}

function load(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src; s.async = true; s.onload = () => resolve(); s.onerror = reject;
    document.head.appendChild(s);
  });
}

// A faint Vanta.js fog in two hues behind the opening screen: two opinions blending.
// Skipped for reduced motion and on small screens.
export default function Vanta() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || innerWidth < 760) return;
    let effect: VantaEffect | null = null;
    let cancelled = false;
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    load("https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js")
      .then(() => load("https://cdn.jsdelivr.net/npm/vanta@0.5.24/dist/vanta.fog.min.js"))
      .then(() => {
        if (cancelled || !ref.current || !window.VANTA?.FOG) return;
        effect = window.VANTA.FOG({
          el: ref.current, mouseControls: false, touchControls: false, gyroControls: false,
          highlightColor: dark ? 0x2a2440 : 0xe7e4f6, midtoneColor: dark ? 0x1f2236 : 0xe9ecf8,
          lowlightColor: dark ? 0x17182a : 0xf1eff8, baseColor: dark ? 0x131424 : 0xf5f4fa, blurFactor: 0.7, speed: 0.6, zoom: 0.8,
        });
      })
      .catch(() => {});
    return () => { cancelled = true; effect?.destroy(); };
  }, []);
  return <div className="vanta" ref={ref} aria-hidden="true" />;
}
