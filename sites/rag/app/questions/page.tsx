import type { Metadata } from "next";
import Explorer from "@/components/Explorer";

export const metadata: Metadata = {
  title: "All 28 questions",
  description: "Every evaluation question with the five passages the model read, its cited answer, the gold answer and the judge model's verdict.",
  alternates: { canonical: "/questions" },
};

export default function Questions() {
  return (
    <div className="wrap pt-10 sm:pt-14">
      <p className="label">The evaluation</p>
      <h1 className="mt-2 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[56px]">All 28 questions</h1>
      <p className="mt-4 max-w-[66ch] text-[17px] leading-relaxed">
        25 questions the documents answer, each with a hand-labelled evidence quote, and 3 near-misses they don’t. Pick one to see the five passages retrieval
        returned, what the model answered, and what the judge model made of it. Green marks the labelled evidence.
      </p>
      <div className="mt-10"><Explorer /></div>
    </div>
  );
}
