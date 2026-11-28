"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/#line", label: "The line" },
  { href: "/#retrieval", label: "Retrieval" },
  { href: "/#refusals", label: "Refusals" },
  { href: "/#cost", label: "Cost" },
  { href: "/method", label: "How it works" },
];

// The mark: an R drawn as a route. The green line leaves its origin station and loops through the bowl;
// the leg is the red branch line, the same grammar as the line map. Same drawing as app/icon.svg.
export function Bullet({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="32" height="32" rx="7" fill="var(--foreground)" />
      <path d="M10.5 25V8.5h6.2a4.8 4.8 0 0 1 0 9.6h-6.2" fill="none" stroke="var(--mark)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.4 18.1 22.4 24.4" stroke="var(--branch)" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="10.5" cy="8.5" r="2.5" fill="#fff" />
    </svg>
  );
}

export default function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 bg-background/95 backdrop-blur-sm supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 sm:px-8">
        <Link href="/" className="-ml-1 flex min-h-11 items-center gap-2.5 rounded-md px-1 text-[16px] font-bold tracking-tight transition-opacity hover:opacity-75">
          <Bullet />
          <span>Cost-efficient RAG</span>
        </Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-full px-3.5 text-[15px] font-semibold transition-colors hover:bg-secondary",
                path === l.href && "underline decoration-mark decoration-[3px] underline-offset-[7px]")}>
              {l.label}
            </Link>
          ))}
        </nav>
        <Button asChild className="ml-auto hidden h-11 rounded-full px-5 font-semibold transition-transform hover:-translate-y-px hover:bg-primary/85 active:translate-y-0 sm:inline-flex lg:ml-2">
          <Link href="/questions" aria-current={path === "/questions" ? "page" : undefined}>All 28 questions</Link>
        </Button>
        <Button variant="outline" size="icon" className="ml-auto size-11 rounded-full sm:ml-0 lg:hidden" aria-expanded={open} aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
          {open ? <X /> : <Menu />}
        </Button>
      </div>
      <div aria-hidden className="h-1.5 bg-mark" />
      <nav id="mobile-nav" aria-label="Main" hidden={!open} className="border-b bg-background lg:hidden">
        <ul className="mx-auto grid max-w-6xl px-5 py-2 sm:px-8">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center gap-3 border-b text-base font-semibold transition-colors hover:text-muted-foreground">
                <span aria-hidden className="size-3 rounded-full border-[3px] border-foreground" />{l.label}
              </Link>
            </li>
          ))}
          <li className="py-3 sm:hidden">
            <Button asChild className="h-12 w-full rounded-full font-semibold hover:bg-primary/85"><Link href="/questions" onClick={() => setOpen(false)}>All 28 questions</Link></Button>
          </li>
        </ul>
      </nav>
    </header>
  );
}
