import type { Metadata } from "next";
import Explorer from "@/components/Explorer";
import questionsJson from "@/public/data/questions.json";
import type { Question } from "@/lib/data";

// Everything but the passages (about 250 KB of the 275 KB file) is rendered on the server, so search engines and
// AI crawlers that do not run JavaScript still read every question, answer, expected answer and verdict.
const LITE = (questionsJson as unknown as Question[]).map((q) => ({ ...q, passages: [] }));

export const metadata: Metadata = {
  title: "All 28 questions",
  description: "All 28 test questions: the five passages the search found, the answer the AI wrote with its sources, and the answer I expected.",
  alternates: { canonical: "/questions" },
  openGraph: { title: "All 28 questions · Cost-efficient RAG", description: "Every test question with the passages found, the answer with sources, and the answer I expected.", url: "/questions", siteName: "Cost-efficient RAG", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

export default function Questions() {
  return (
    <div className="wrap pt-10 sm:pt-14">
      <p className="label">The test</p>
      <h1 className="mt-2 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[56px]">All 28 questions</h1>
      <p className="mt-4 max-w-[66ch] text-[17px] leading-relaxed">
        I wrote these by hand: 25 that the documents answer and 3 that sound related but aren’t in them. Pick one to see the five passages the search found,
        the answer the AI wrote, and the answer I expected. Green marks the sentence that actually answers the question.
      </p>
      <div className="mt-10"><Explorer initial={LITE} /></div>
    </div>
  );
}
