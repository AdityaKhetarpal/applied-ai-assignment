import type { Metadata } from "next";
import Explorer from "@/components/Explorer";
import questionsJson from "@/public/data/questions.json";
import type { Question } from "@/lib/data";

// Everything but the passages (about 250 KB of the 275 KB file) is rendered on the server, so search engines and
// AI crawlers that do not run JavaScript still read every question, answer, gold answer and verdict.
const LITE = (questionsJson as unknown as Question[]).map((q) => ({ ...q, passages: [] }));

export const metadata: Metadata = {
  title: "All 28 questions",
  description: "Every evaluation question with the five passages the model read, its cited answer, the gold answer and the judge model's verdict.",
  alternates: { canonical: "/questions" },
  openGraph: { title: "All 28 questions · Cost-efficient RAG", description: "Every evaluation question with the passages retrieved, the cited answer, the gold answer and the judge model's verdict.", url: "/questions", siteName: "Cost-efficient RAG", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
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
      <div className="mt-10"><Explorer initial={LITE} /></div>
    </div>
  );
}
