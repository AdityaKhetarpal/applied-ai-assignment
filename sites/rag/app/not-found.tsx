import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="wrap pt-14 sm:pt-20">
      <svg viewBox="0 0 360 90" className="w-full max-w-sm" role="img" aria-label="A line that ends before the next station">
        <line x1="12" y1="45" x2="210" y2="45" stroke="var(--mark)" strokeWidth="12" strokeLinecap="round" />
        <line x1="236" y1="45" x2="348" y2="45" stroke="var(--border)" strokeWidth="12" strokeLinecap="round" strokeDasharray="2 18" />
        <circle cx="20" cy="45" r="16" fill="#fff" stroke="var(--foreground)" strokeWidth="7" />
        <rect x="200" y="20" width="12" height="50" rx="3" fill="var(--branch)" />
        <circle cx="330" cy="45" r="13" fill="#fff" stroke="var(--border)" strokeWidth="5" />
      </svg>
      <p className="label mt-8">404</p>
      <h1 className="mt-2 max-w-[18ch] text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[56px]">This stop isn’t on the line</h1>
      <p className="mt-4 max-w-[52ch] text-[17px] leading-relaxed">The page you asked for doesn’t exist. Like an off-topic question, it was turned away before anything was fetched.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Button asChild className="h-12 rounded-full px-6 text-[15px] font-semibold hover:bg-primary/85"><Link href="/">Back to the line</Link></Button>
        <Button asChild variant="outline" className="h-12 rounded-full px-6 text-[15px] font-semibold hover:bg-secondary"><Link href="/questions">All 28 questions</Link></Button>
        <Button asChild variant="outline" className="h-12 rounded-full px-6 text-[15px] font-semibold hover:bg-secondary"><Link href="/method">How it works</Link></Button>
      </div>
    </div>
  );
}
