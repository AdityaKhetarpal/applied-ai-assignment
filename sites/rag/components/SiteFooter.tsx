import Link from "next/link";
import { Bullet } from "@/components/SiteHeader";
import { REPO } from "@/lib/data";

const COLS: { title: string; links: [string, string][] }[] = [
  { title: "On this site", links: [["/#line", "Overview"], ["/#results", "Results"], ["/#cost", "Cost"], ["/#next", "Next steps"]] },
  { title: "Pages", links: [["/questions", "All 28 questions"], ["/method", "How I built it"]] },
  { title: "Code", links: [[REPO, "GitHub repo"], [`${REPO}/tree/main/p1_rag`, "The RAG code"]] },
  { title: "Elsewhere", links: [["https://llm-judge-bias.vercel.app", "My LLM-as-judge project"], ["https://adityakhetarpal.vercel.app", "Aditya’s portfolio"], ["https://www.linkedin.com/in/adityakhetarpal", "Aditya on LinkedIn"]] },
];

export default function SiteFooter() {
  return (
    <footer className="mt-24 border-t-[6px] border-mark bg-card">
      <div className="wrap grid gap-10 py-12 lg:grid-cols-[1.2fr_2fr]">
        <div>
          <p className="flex items-center gap-2.5 text-[16px] font-bold"><Bullet />Cost-efficient RAG</p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4">
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="label">{c.title}</p>
              <ul className="mt-2">
                {c.links.map(([href, label]) => (
                  <li key={href}>
                    {href.startsWith("http") ? (
                      <a href={href} className="inline-flex min-h-10 items-center text-[15px] underline-offset-4 transition-colors hover:text-mark-ink hover:underline">{label}</a>
                    ) : (
                      <Link href={href} className="inline-flex min-h-10 items-center text-[15px] underline-offset-4 transition-colors hover:text-mark-ink hover:underline">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t">
        <p className="wrap py-5 text-[13px] text-muted-foreground">
          © 2026 Aditya Khetarpal ⋅ Built on 20 public documents, each under its own licence (listed on How I built it).
        </p>
      </div>
    </footer>
  );
}
