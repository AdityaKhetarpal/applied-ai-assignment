"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import Mark from "@/components/Mark";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/#biases", label: "Biases" },
  { href: "/#labels", label: "Labels" },
  { href: "/#ab", label: "A/B" },
  { href: "/#release", label: "Release gate" },
  { href: "/method", label: "How it judges" },
];

export default function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const onCases = path === "/cases";
  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-sm supports-[backdrop-filter]:bg-background/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 sm:px-8">
        <Link href="/" className="-ml-1 flex min-h-11 items-center gap-2.5 rounded-md px-1 font-semibold tracking-tight transition-opacity hover:opacity-80">
          <Mark />
          <span>LLM-as-judge</span>
        </Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-md px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
                path === l.href && "text-foreground underline decoration-mark decoration-2 underline-offset-[6px]")}>
              {l.label}
            </Link>
          ))}
        </nav>
        {!onCases && (
          <Button asChild className="ml-auto hidden h-11 rounded-full bg-mark px-5 text-foreground hover:bg-mark/85 sm:inline-flex lg:ml-2">
            <Link href="/cases">Read all 30 cases</Link>
          </Button>
        )}
        <Button variant="outline" size="icon" className={cn("ml-auto size-11 bg-card lg:hidden", !onCases && "sm:ml-0")} aria-expanded={open} aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
          {open ? <X /> : <Menu />}
        </Button>
      </div>
      <nav id="mobile-nav" aria-label="Main" hidden={!open} className="border-t bg-background lg:hidden">
        <ul className="mx-auto grid max-w-6xl px-5 py-2 sm:px-8">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b text-base transition-colors hover:text-muted-foreground">{l.label}</Link>
            </li>
          ))}
          {!onCases && <li className="py-3 sm:hidden">
            <Button asChild className="h-12 w-full rounded-full bg-mark text-foreground hover:bg-mark/85"><Link href="/cases" onClick={() => setOpen(false)}>Read all 30 cases</Link></Button>
          </li>}
        </ul>
      </nav>
    </header>
  );
}
