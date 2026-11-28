import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ARC } from "@/lib/dial";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

// The 404, as a meter with no reading: a page judged in both orders and missing both times.
export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-12 sm:px-8 sm:pt-20 md:grid-cols-2">
      <div>
        <p className="label">Error 404</p>
        <h1 className="mt-2 text-balance text-[34px] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[48px]">No valid verdict for this page</h1>
        <p className="mt-4 max-w-[48ch] text-[17px] leading-relaxed">The address may be mistyped, or the page was moved. Judged in both orders, there was nothing at it either time.</p>
        <div className="mt-7 flex flex-col gap-3 min-[420px]:flex-row">
          <Button asChild className="h-12 rounded-full bg-mark px-6 text-base text-foreground hover:bg-mark/85"><Link href="/">Go to the results</Link></Button>
          <Button asChild variant="outline" className="h-12 rounded-full bg-card px-6 text-base hover:bg-secondary"><Link href="/cases">Read all 30 cases</Link></Button>
        </div>
        <p className="mt-6 text-[15px] text-muted-foreground">Or see <Link className="underline underline-offset-4 hover:text-foreground" href="/method">how it judges</Link>, or tell <a className="underline underline-offset-4 hover:text-foreground" href="https://www.linkedin.com/in/adityakhetarpal">Aditya on LinkedIn</a>.</p>
      </div>
      <div className="rounded-2xl border bg-card p-6" aria-hidden="true">
        <svg viewBox="0 0 120 82" className="mx-auto w-full max-w-[260px]">
          <path d={ARC} fill="none" stroke="var(--border)" strokeWidth="8" strokeLinecap="round" />
          <line x1="60" y1="52" x2="60" y2="15" stroke="var(--mark)" strokeWidth="3.2" strokeLinecap="round" transform="rotate(-120 60 52)" />
          <circle cx="60" cy="52" r="5.5" fill="var(--foreground)" />
        </svg>
        <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-[13px]">
          <div className="rounded-lg bg-background p-3"><span className="text-muted-foreground">Shown first</span><br />no page</div>
          <div className="rounded-lg bg-background p-3"><span className="text-muted-foreground">Shown second</span><br />no page</div>
        </div>
      </div>
    </div>
  );
}
