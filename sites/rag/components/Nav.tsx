"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "The answer"],
  ["/questions", "All 28 questions"],
  ["/method", "How it works"],
] as const;

// The mark: a page with one highlighted line, which is what retrieval hands the model.
function Mark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="2.5" width="16" height="19" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="7" y="7" width="10" height="1.8" rx=".9" fill="currentColor" opacity=".45" />
      <rect x="6.2" y="10.6" width="11.6" height="3.4" rx="1" fill="var(--hl)" />
      <rect x="7" y="11.4" width="9" height="1.8" rx=".9" fill="currentColor" />
      <rect x="7" y="16" width="7" height="1.8" rx=".9" fill="currentColor" opacity=".45" />
    </svg>
  );
}

export default function Nav() {
  const path = usePathname();
  return (
    <header className="top">
      <div className="wrap">
        <Link href="/" className="brand"><Mark />Cost-efficient RAG</Link>
        <nav className="nav" aria-label="Pages">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
