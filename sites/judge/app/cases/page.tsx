import type { Metadata } from "next";
import CaseBrowser from "@/components/CaseBrowser";
import casesJson from "@/public/data/cases.json";
import type { Case } from "@/lib/data";

export const metadata: Metadata = {
  title: "All 30 cases",
  description: "Every case in the core suite: the v1 and v2 answers, the naive and fixed judges' verdicts in both orders with their reasons, and the rubric scores.",
  alternates: { canonical: "/cases" },
};

export default function Cases() {
  return (
    <div className="wrap">
      <section className="page-head">
        <h1 className="title">All 30 cases</h1>
        <p className="sub">
          False premises, facts, formatting instructions, maths, reasoning, summaries, extraction, tone and safety. For each: the answers from both prompt
          versions, the verdict each judge gave in each order with its stated reason, and the fixed judge&apos;s scores.
        </p>
      </section>
      <CaseBrowser cases={casesJson as unknown as Case[]} />
    </div>
  );
}
