"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "The answer"],
  ["/cases", "All 30 cases"],
  ["/method", "How it judges"],
] as const;

// The mark: two cards, A and B, with an arrow loop between them: the order swap every verdict must survive.
function Mark() {
  return (
    <svg width="26" height="24" viewBox="0 0 26 24" aria-hidden="true">
      <rect x="1.5" y="6" width="9" height="12" rx="2" fill="var(--naive)" />
      <rect x="15.5" y="6" width="9" height="12" rx="2" fill="var(--fixed)" />
      <path d="M6 4.5 C 8 0.8, 18 0.8, 20 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M20 19.5 C 18 23.2, 8 23.2, 6 19.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default function Nav() {
  const path = usePathname();
  return (
    <header className="top">
      <div className="wrap">
        <Link href="/" className="brand"><Mark />LLM-as-judge, bias measured</Link>
        <nav className="nav" aria-label="Pages">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
