import Link from "next/link";
import { Bullet } from "@/components/SiteHeader";
import { REPO } from "@/lib/data";

const COLS: { title: string; links: [string, string][] }[] = [
  { title: "On this site", links: [["/#line", "The line"], ["/#retrieval", "Retrieval"], ["/#refusals", "Refusals"], ["/#cost", "Cost"]] },
  { title: "Pages", links: [["/questions", "All 28 questions"], ["/method", "How it works"]] },
  { title: "Code", links: [[REPO, "GitHub repo"], [`${REPO}/tree/main/p1_rag`, "The RAG service"]] },
  { title: "Elsewhere", links: [["https://llm-judge-bias.vercel.app", "LLM-as-judge pipeline"], ["https://www.linkedin.com/in/adityakhetarpal", "Aditya on LinkedIn"]] },
];

export default function SiteFooter() {
  return (
    <footer className="mt-24 border-t-[6px] border-mark bg-card">
      <div className="wrap grid gap-10 py-12 lg:grid-cols-[1.2fr_2fr]">
        <div>
          <p className="flex items-center gap-2.5 text-[16px] font-bold"><Bullet />Cost-efficient RAG</p>
          <p className="mt-3 max-w-[42ch] text-[15px] text-muted-foreground">
            Question answering over 20 public AI documents on a LanceDB table inside the app, measured. Companion project:{" "}
            <a href="https://llm-judge-bias.vercel.app" className="font-semibold text-foreground underline underline-offset-4 transition-colors hover:text-mark-ink">the LLM-as-judge pipeline</a>.
          </p>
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
          © 2026 Aditya Khetarpal · Corpus: 20 public documents pinned to commit SHAs, under their upstream licences (MIT, Apache-2.0, CC-BY-4.0 and others, listed on How it works).
          Every model call is in the call log.
        </p>
      </div>
    </footer>
  );
}
