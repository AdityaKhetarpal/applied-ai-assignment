import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BlurFade } from "@/components/magicui/blur-fade";
import LineMap, { type Station } from "@/components/LineMap";
import DriftLines from "@/components/DriftLines";
import RideAlong from "@/components/RideAlong";
import questionsJson from "@/public/data/questions.json";
import { REPO, S, at, pct, usd, type Question } from "@/lib/data";

const Q = questionsJson as unknown as Question[];

const LD = {
  "@context": "https://schema.org", "@type": "SoftwareSourceCode",
  name: "Cost-efficient RAG on LanceDB",
  description: "A small question-answering tool over 20 public AI documents. It finds the right passages, writes an answer with sources, and keeps the search index in free, open-source LanceDB instead of a paid database.",
  url: "https://cost-efficient-rag.vercel.app", codeRepository: REPO, programmingLanguage: "Python",
  keywords: ["RAG", "LanceDB", "question answering", "vector database cost", "Pinecone"],
  author: {
    "@type": "Person", "@id": "https://adityakhetarpal.vercel.app/#person", name: "Aditya Khetarpal", url: "https://adityakhetarpal.vercel.app",
    sameAs: ["https://www.linkedin.com/in/adityakhetarpal", "https://github.com/AdityaKhetarpal", "https://x.com/0xAditya_k"],
  },
};

export default function Home() {
  const A = S.answers;
  const ans = Q.filter((q) => q.answerable);
  const right = ans.filter((q) => !q.refused && q.correct).length;
  const unans = Q.filter((q) => !q.answerable);
  const unansRefused = unans.filter((q) => q.refused).length;
  const refused = Q.filter((q) => q.refused);
  const hero = Q.find((q) => q.id === "q18")!;
  const hits5 = ans.filter((q) => q.hit).length;
  const off = S.offtopic.rows;
  const offRefused = off.filter((r) => r.refused_by_gate).length;
  const missed = ans.find((q) => q.refused)!;
  const wrong = ans.find((q) => !q.refused && !q.correct)!;

  // Chunk sizes I tried: how many of the 25 questions had the right passage in the 5 the AI reads.
  const def = `${S.default.chunk_size}/${S.default.chunk_overlap}`;
  const found = (k: string) => Math.round(S.chunk_sweep[k].metrics["@5"].hit * ans.length);
  const bestOther = Math.max(...Object.keys(S.chunk_sweep).filter((k) => k !== def).map(found));

  // The priced example: 1 million passages, 100,000 questions a month.
  const c1m = S.cost.rows.find((r) => r.vectors === 1_000_000)!;
  const c10m = S.cost.rows.find((r) => r.vectors === 10_000_000)!;
  const costRows: [string, string, number][] = [
    ["LanceDB inside a server I already run", "only storage and a backup", c1m.lancedb.incremental_if_embedded_in_existing_api_host],
    ["LanceDB on its own small server", "one AWS machine", c1m.lancedb.total],
    ["Pinecone serverless", "Pinecone’s $50 monthly minimum applies", c1m.pinecone_serverless.total_with_minimum],
    ["Pinecone pods", "always-on capacity", c1m.pinecone_pods_legacy.total],
  ];

  const stations: Station[] = [
    { name: "Question", sub: `${Q.length} test questions` },
    { name: "Understand", sub: "turned into numbers" },
    { name: "Search", sub: `${A.k} closest passages` },
    { name: "Check", sub: "is it on-topic?", branch: { label: "Off-topic: stopped before the AI", n: `${offRefused} of ${off.length}` } },
    { name: "Write", sub: "AI reads the passages", branch: { label: "Not in the passages: says so", n: `${refused.length} of ${Q.length}` } },
    { name: "Answer + sources", sub: `${right} of ${ans.length} right`, end: true },
  ];

  const headline: [string, string][] = [
    [`${right} of ${ans.length}`, "questions answered right"],
    [`${unansRefused} of ${unans.length}`, "times it said “not in the documents”, correctly"],
    [pct(A.answers_with_valid_citation), "of answers point to a real source"],
    [`${(A.latency_ms.e2e_p50 / 1000).toFixed(1)} s`, "typical time for an answer"],
  ];

  const results: [string, string][] = [
    ["Questions answered right", `${right} of ${ans.length}`],
    [`The right passage was among the ${A.k} the AI read`, `${hits5} of ${ans.length}`],
    ["Said “not in the documents” when that was true", `${unansRefused} of ${unans.length}`],
    ["Off-topic questions stopped before the AI was called", `${offRefused} of ${off.length}`],
    ["Answers whose sources point to a real passage", pct(A.answers_with_valid_citation)],
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />

      {/* Overview: a centred card over slowly drifting lines */}
      <section id="line" className="relative scroll-mt-24 overflow-hidden">
        <DriftLines />
        <div className="wrap relative py-14 sm:py-24">
          <div className="mx-auto flex max-w-[760px] flex-col items-center gap-5 rounded-[var(--radius)] bg-background/90 px-6 py-10 text-center sm:px-12">
            <p className="label">A RAG project by Aditya Khetarpal</p>
            <h1 className="text-balance text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[60px]">Answers with sources, without a paid database</h1>
            <p className="max-w-[54ch] text-[17px] leading-relaxed sm:text-[18px]">
              I built a tool that answers questions about {S.n_docs} public AI documents. It looks things up first, then answers, and shows where each sentence
              came from. That’s what RAG means. It runs on LanceDB, a free open-source library, instead of a paid service like Pinecone.
            </p>
            <div className="mt-1 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
              <Button asChild className="h-12 w-full rounded-full px-6 sm:w-auto text-[15px] font-semibold transition-transform hover:-translate-y-px hover:bg-primary/85 active:translate-y-0">
                <Link href="/questions">See all {Q.length} questions</Link>
              </Button>
              <Button asChild variant="outline" className="h-12 w-full rounded-full bg-background px-6 text-[15px] font-semibold hover:bg-secondary sm:w-auto">
                <Link href="/method">How I built it</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap" aria-label="Headline results">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border bg-border lg:grid-cols-4">
          {headline.map(([v, k]) => (
            <div key={k} className="bg-background p-4 sm:p-5">
              <dd className="tabular text-[28px] font-extrabold leading-none sm:text-[34px]">{v}</dd>
              <dt className="mt-2 text-[14px] leading-snug text-muted-foreground sm:text-[15px]">{k}</dt>
            </div>
          ))}
        </dl>

        <h2 className="mt-16 text-[26px] font-extrabold tracking-[-0.02em] sm:text-[32px]">What happens to a question</h2>
        <p className="mt-2 max-w-[66ch] text-[16px] text-muted-foreground">
          Every question goes down the same line. The red branches are the two places it can stop and say it doesn’t know, which is better than making something up.
        </p>
        <div className="mt-10">
          <LineMap stations={stations} label="The steps a question goes through, with the two places it can stop and say it doesn’t know" />
        </div>
      </section>

      {/* One real question */}
      <section className="wrap mt-20 scroll-mt-24 border-t pt-14" aria-labelledby="ride-h">
        <h2 id="ride-h" className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">One question, start to finish</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] text-muted-foreground">
          This is question {Number(hero.id.slice(1))} exactly as it ran. Here are the {A.k} passages the search found, best match first. The green highlight
          is the sentence that actually answers it.
        </p>
        <div className="mt-8"><RideAlong q={hero} /></div>
      </section>

      {/* Results */}
      <section id="results" className="wrap mt-20 scroll-mt-24 border-t pt-14">
        <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-14">
          <div>
            <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">How well it worked</h2>
            <p className="mt-3 max-w-[58ch] text-[17px] leading-relaxed">
              I wrote {Q.length} test questions by hand: {ans.length} that the documents answer, each with the exact sentence that answers it, and {unans.length} that
              sound related but the documents don’t answer. I also tried {off.length} off-topic ones, like a chocolate cake recipe. Then I checked every answer.
            </p>
            <dl className="mt-6 divide-y border-y">
              {results.map(([k, v], i) => (
                <BlurFade key={k} delay={0.05 * i} inView className="flex items-baseline justify-between gap-6 py-4">
                  <dt className="text-[16px]">{k}</dt>
                  <dd className="tabular shrink-0 text-[22px] font-extrabold">{v}</dd>
                </BlurFade>
              ))}
            </dl>
            <p className="mt-4 text-[14px] text-muted-foreground">
              To check the answers, a second AI model from a different company compared each one with the passages and with the answer I expected.
            </p>
          </div>

          <div className="space-y-6">
            <div className="rounded-[var(--radius)] border bg-card p-5 sm:p-6">
              <h3 className="text-[20px] font-extrabold">The two it got wrong</h3>
              <ul className="mt-3 space-y-4 text-[16px] leading-relaxed">
                <li>
                  <b>“{missed.question}”</b> The search didn’t find the right passage, so the tool said it couldn’t find the answer. It didn’t make one up.
                </li>
                <li>
                  <b>“{wrong.question}”</b> The answer listed one more metric than the answer I expected. It matched the passage, but I still count it as wrong.
                </li>
              </ul>
            </div>
            <div className="rounded-[var(--radius)] border p-5 sm:p-6">
              <h3 className="text-[20px] font-extrabold">What made the biggest difference</h3>
              <p className="mt-3 text-[16px] leading-relaxed">
                How I split the documents into pieces. I tried {Object.keys(S.chunk_sweep).length} piece sizes. Pieces of about {S.default.chunk_size} tokens (a few
                paragraphs) put the right passage in front of the AI for {found(def)} of {ans.length} questions. The smaller sizes managed {bestOther} at best.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Cost */}
      <section id="cost" className="wrap mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">What it costs a month</h2>
        <p className="mt-3 max-w-[66ch] text-[17px] leading-relaxed">
          My test set is small, so I priced a bigger version: 1 million passages and {S.cost.assumptions.queries_per_month.toLocaleString("en-US")} questions a month,
          using AWS and Pinecone prices I checked on 25 November 2026.
        </p>
        <div className="mt-6 overflow-hidden rounded-[var(--radius)] border">
          <Table>
            <TableCaption className="sr-only">Monthly cost for 1 million passages and 100,000 questions a month</TableCaption>
            <TableHeader>
              <TableRow className="bg-foreground hover:bg-foreground">
                <TableHead className="h-11 pl-4 font-bold text-background">Option</TableHead>
                <TableHead className="h-11 pr-4 text-right font-bold text-background">Per month</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {costRows.map(([name, note, v], i) => (
                <TableRow key={name} className={i === 0 ? "bg-evidence/60 font-bold hover:bg-evidence" : undefined}>
                  <TableCell className="whitespace-normal py-3 pl-4 text-[15px]">
                    {name}
                    <span className="block text-[13px] font-normal text-muted-foreground">{note}</span>
                  </TableCell>
                  <TableCell className="tabular py-3 pr-4 text-right text-[17px] font-extrabold">{usd(v)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div className="mt-8 max-w-[66ch]">
          <h3 className="text-[20px] font-extrabold">When Pinecone is the better choice</h3>
          <p className="mt-2 text-[16px] leading-relaxed">
            Running it myself isn’t always cheaper. For a huge index (10 million passages) at the same number of questions, Pinecone serverless works out about
            {" "}${Math.round(c10m.lancedb.total - c10m.pinecone_serverless.total_with_minimum)} a month cheaper than my own server. And if the tool had to stay up
            around the clock with a team on call, paying for a managed service would be worth it.
          </p>
        </div>
      </section>

      {/* Limits */}
      <section id="next" className="wrap mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">What I’d improve next</h2>
        <ul className="mt-6 max-w-3xl space-y-3.5">
          {[
            `${Q.length} questions is a small test. One question moves a score by 4 points.`,
            "I picked the piece size using the same questions I scored it on, so the search results look a little better than they would on new questions.",
            `The right passage came first only ${pct(at(1).hit)} of the time. A step that re-sorts the top results more carefully is the next thing I’d add.`,
            "It runs on one machine with no spare copy, so if that machine goes down, so does the tool.",
            "The answers were graded by a second AI model. I didn’t check its grades against a person’s.",
          ].map((t) => (
            <li key={t} className="flex gap-3.5 text-[16px] leading-relaxed">
              <span aria-hidden className="mt-[7px] size-3.5 shrink-0 rounded-[3px] border-[3px] border-branch bg-white" />{t}
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap mt-20">
        <div className="flex flex-col gap-6 rounded-[var(--radius)] bg-foreground p-7 text-background sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-[56ch] text-[18px] leading-relaxed">
            Every number here comes from the results files in the repo. Every AI call is saved in a log, so anyone can rerun the whole test without an API key.
          </p>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild className="h-12 w-full rounded-full bg-mark sm:w-auto px-6 text-[15px] font-bold text-foreground hover:bg-[#2cc184]">
              <Link href="/questions">See all {Q.length} questions <ArrowRight aria-hidden /></Link>
            </Button>
            <Button asChild variant="outline" className="h-12 w-full rounded-full border-white/40 sm:w-auto bg-transparent px-6 text-[15px] font-semibold text-background hover:bg-white/10 hover:text-background">
              <a href={REPO}>Code on GitHub</a>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
