import type { Metadata } from "next";
import CaseBrowser from "@/components/CaseBrowser";
import casesJson from "@/public/data/cases.json";
import type { Case } from "@/lib/data";

export const metadata: Metadata = {
  title: "All 30 cases",
  description: "Every case in the core suite: the v1 and v2 answers, the naive and mitigated judges' verdicts in both orders with their reasons, and the rubric scores.",
  alternates: { canonical: "/cases" },
  openGraph: { title: "All 30 cases · LLM-as-judge bias, measured", description: "Both answers to each task, every verdict in both orders with its reason, and the rubric scores.", url: "/cases", siteName: "LLM-as-judge bias, measured", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

export default function Cases() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14">
      <p className="label">Core suite</p>
      <h1 className="mt-2 text-[32px] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[48px]">All 30 cases</h1>
      <p className="mt-4 max-w-[62ch] text-pretty text-[17px] leading-relaxed">
        False premises, facts, formatting instructions, maths, reasoning, summaries, extraction, tone and safety. For each: both prompt versions’ answers,
        every verdict in each order with its stated reason, and the mitigated judge’s scores.
      </p>
      <div className="mt-8"><CaseBrowser cases={casesJson as unknown as Case[]} /></div>
    </div>
  );
}
