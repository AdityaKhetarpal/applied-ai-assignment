import Link from "next/link";
import Mark from "@/components/Mark";
import { REPO } from "@/lib/data";

const COLS = [
  { h: "Results", links: [["/#biases", "Five biases"], ["/#labels", "Human labels"], ["/#ab", "Prompt A/B"], ["/#release", "Release gate"]] },
  { h: "Pages", links: [["/cases", "All 30 cases"], ["/method", "How it judges"]] },
  { h: "Code", links: [[REPO, "GitHub repo"], [`${REPO}/blob/main/logs/llm_calls.jsonl`, "Every LLM call"]] },
  { h: "Elsewhere", links: [["https://cost-efficient-rag.vercel.app", "Cost-efficient RAG"], ["https://adityakhetarpal.vercel.app", "Aditya’s portfolio"], ["https://www.linkedin.com/in/adityakhetarpal", "Aditya on LinkedIn"]] },
];

export default function SiteFooter() {
  return (
    <footer className="mt-24 border-t bg-card">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 px-5 py-12 sm:px-8 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="col-span-2 md:col-span-1">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2.5 font-semibold transition-opacity hover:opacity-80"><Mark />LLM-as-judge</Link>
        </div>
        {COLS.map((c) => (
          <div key={c.h}>
            <h2 className="label">{c.h}</h2>
            <ul className="mt-2">
              {c.links.map(([href, label]) => (
                <li key={href}>
                  {href.startsWith("http") ? (
                    <a href={href} className="inline-flex min-h-10 items-center text-sm underline-offset-4 transition-colors hover:text-muted-foreground hover:underline">{label}</a>
                  ) : (
                    <Link href={href} className="inline-flex min-h-10 items-center text-sm underline-offset-4 transition-colors hover:text-muted-foreground hover:underline">{label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <p className="border-t py-5 text-[13px] text-muted-foreground">
          © 2026 Aditya Khetarpal · Models served by Groq: qwen/qwen3.8-27b generates, openai/gpt-oss-120b judges. Every prompt and raw verdict is in the call log.
        </p>
      </div>
    </footer>
  );
}
