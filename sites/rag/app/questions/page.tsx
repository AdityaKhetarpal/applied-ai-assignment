import type { Metadata } from "next";
import Explorer from "@/components/Explorer";

export const metadata: Metadata = {
  title: "All 28 questions",
  description: "Every evaluation question with the five passages the model read, its cited answer, the gold answer and the judge model's verdict.",
  alternates: { canonical: "/questions" },
};

export default function Questions() {
  return (
    <div className="wrap">
      <section className="page-head">
        <h1 className="title">All 28 questions</h1>
        <p className="sub">
          25 questions the documents answer, each with a hand-labelled evidence quote, and 3 near-misses they don&apos;t. Pick one to see the five
          passages retrieval returned, what the model answered, and what the judge model made of it. Yellow marks the labelled evidence.
        </p>
      </section>
      <Explorer />
    </div>
  );
}
