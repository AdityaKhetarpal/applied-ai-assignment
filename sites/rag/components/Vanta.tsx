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

// A faint Vanta.js field of dots behind the opening screen: points in an embedding space.
// Skipped for reduced motion and on small screens.
export default function Vanta() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || innerWidth < 760) return;
    let effect: VantaEffect | null = null;
    let cancelled = false;
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    load("https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js")
      .then(() => load("https://cdn.jsdelivr.net/npm/vanta@0.5.24/dist/vanta.dots.min.js"))
      .then(() => {
        if (cancelled || !ref.current || !window.VANTA?.DOTS) return;
        effect = window.VANTA.DOTS({
          el: ref.current, mouseControls: false, touchControls: false, gyroControls: false,
          color: dark ? 0x2b4a4f : 0xb9cbd2, color2: dark ? 0x2b4a4f : 0xb9cbd2,
          backgroundColor: dark ? 0x10171c : 0xeef2f4, size: 2.2, spacing: 26, showLines: false, scale: 1, scaleMobile: 1,
        });
      })
      .catch(() => {});
    return () => { cancelled = true; effect?.destroy(); };
  }, []);
  return <div className="vanta" ref={ref} aria-hidden="true" />;
}
