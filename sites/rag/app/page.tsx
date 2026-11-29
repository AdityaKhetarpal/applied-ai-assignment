import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BlurFade } from "@/components/magicui/blur-fade";
import LineMap, { type Station } from "@/components/LineMap";
import RideAlong from "@/components/RideAlong";
import CostCalc from "@/components/CostCalc";
import { GateStrip, Stops } from "@/components/Charts";
import questionsJson from "@/public/data/questions.json";
import { REPO, S, at, ms, num, pct, type Question } from "@/lib/data";
import { cn } from "@/lib/utils";

const Q = questionsJson as unknown as Question[];

const LD = {
  "@context": "https://schema.org", "@type": "SoftwareSourceCode",
  name: "Cost-efficient RAG on LanceDB",
  description: "A retrieval-augmented question-answering service over 20 public AI documents on an embedded LanceDB table, evaluated for retrieval, faithfulness, refusals, latency and monthly cost.",
  url: "https://cost-efficient-rag.vercel.app", codeRepository: REPO, programmingLanguage: "Python",
  keywords: ["RAG", "LanceDB", "FAISS", "bge-small-en-v1.5", "FastAPI", "retrieval evaluation", "vector database cost"],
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
  const rightWhenHit = ans.filter((q) => q.hit && !q.refused && q.correct).length;
  const def = `${S.default.chunk_size}/${S.default.chunk_overlap}`;
  const nChunks = S.chunk_sweep[def].n_chunks;
  const sweep = Object.entries(S.chunk_sweep);
  const off = S.offtopic.rows;
  const offRefused = off.filter((r) => r.refused_by_gate).length;
  const L = S.latency_ms;
  const [s100k, s1m] = S.scale.rows;
  const best = (r: typeof s1m) => r.ivfpq.find((v) => v.refine_factor === 50)!;
  const falseRefused = Math.round(A.false_refusal_rate * A.n_answerable);

  const stations: Station[] = [
    { name: "Question", sub: `${Q.length} in the evaluation` },
    { name: "Embed", sub: "bge-small, 384 dims", t: ms(hero.latency_ms.embed_ms) },
    { name: "Search", sub: `top ${A.k} of ${nChunks}`, t: ms(hero.latency_ms.retrieve_ms) },
    { name: "Gate", sub: `≥ ${A.min_score.toFixed(2)}`, branch: { label: "Off-topic: refused, no model call", n: `${offRefused} of ${off.length}` } },
    { name: "Answer", sub: A.generator.replace("qwen/", ""), t: ms(hero.latency_ms.llm_ms), branch: { label: "Model finds no answer: refused", n: `${refused.length} of ${Q.length}` } },
    { name: "Cited answer", sub: `${right} of ${ans.length} right`, end: true },
  ];

  const answerFacts: [string, string][] = [
    [`Claims supported by the passages (faithfulness), across ${A.answered_answerable} answers`, pct(A.faithfulness_mean)],
    ["Answers whose citations all point to a real passage", pct(A.answers_with_valid_citation)],
    ["Correct against the hand-written gold answer", `${right} of ${ans.length}`],
    ["Relevance to the question, out of 5", A.relevance_mean_1to5.toFixed(2)],
    ["Gold-answer words that appear in the answer", pct(A.gold_token_recall)],
  ];
  const timetable: [string, number, number][] = [
    ["Embed the question", L.embed_query.p50, L.embed_query.p95],
    [`LanceDB search over ${nChunks} passages`, L.lancedb_search.p50, L.lancedb_search.p95],
    ["Search with a topic filter", L.lancedb_search_filtered.p50, L.lancedb_search_filtered.p95],
    ["Question to cited answer, with the model", A.latency_ms.e2e_p50, A.latency_ms.e2e_p95],
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />

      {/* The line */}
      <section id="line" className="wrap scroll-mt-24 pt-10 sm:pt-16">
        <p className="label flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full bg-mark" />Line R · question to cited answer</p>
        <h1 className="mt-3 max-w-[17ch] text-balance text-[42px] font-extrabold leading-[1] tracking-[-0.03em] sm:text-[68px]">Every question takes the same line</h1>
        <p className="mt-6 max-w-[62ch] text-[18px] leading-relaxed sm:text-[19px]">
          A question-answering service over {S.n_docs} public AI documents, built on a LanceDB table that runs inside the app instead of a paid
          vector database. It answered <b>{right} of {ans.length}</b> questions right with a citation for every sentence, and refused all {unans.length} that
          its documents couldn’t answer. The times on the line are question 18, as it ran.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button asChild className="h-12 w-full rounded-full px-6 sm:w-auto text-[15px] font-semibold transition-transform hover:-translate-y-px hover:bg-primary/85 active:translate-y-0">
            <Link href="/questions">Read all 28 questions</Link>
          </Button>
          <Button asChild variant="outline" className="h-12 w-full rounded-full px-6 text-[15px] font-semibold hover:bg-secondary sm:w-auto">
            <Link href="/method">See how it works</Link>
          </Button>
        </div>
        <div className="mt-12 sm:mt-14">
          <LineMap stations={stations} label="The pipeline drawn as a transit line, with the two ways a question leaves without an answer" />
        </div>
        <p className="mt-6 max-w-[72ch] text-[15px] text-muted-foreground">
          Both branches are refusals, by design. None of the 28 evaluation questions left at the gate; the {off.length} off-topic probes all did. The model’s
          branch took the {unansRefused} questions the documents can’t answer, and {falseRefused} answerable one whose evidence wasn’t retrieved.
        </p>
      </section>

      <section className="wrap mt-20 scroll-mt-24 border-t pt-14" aria-labelledby="ride-h">
        <h2 id="ride-h" className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">Question 18, stop by stop</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] text-muted-foreground">The five passages retrieval handed the model, best match first, and the answer it wrote. Green marks the labelled evidence.</p>
        <div className="mt-8"><RideAlong q={hero} nChunks={nChunks} /></div>
      </section>

      {/* Retrieval */}
      <section id="retrieval" className="wrap mt-20 scroll-mt-24 border-t pt-14">
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          <div>
            <h2 className="text-balance text-[30px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[40px]">How far down the right passage was</h2>
            <div className="mt-4 max-w-[58ch] space-y-4 text-[17px] leading-relaxed">
              <p>
                The weak link was retrieval, not the model: the right passage came first only {pct(at(1).hit)} of the time, so the model reads the top {A.k}.
                For {hits5} of {ans.length} questions the labelled evidence was in that window, and the model answered {rightWhenHit} of those {hits5} correctly.
              </p>
              <p>
                The one question whose evidence wasn’t retrieved (what the three Ms in BGE-M3 stand for) became an honest “I couldn’t find that” rather than a made-up answer.
              </p>
            </div>
          </div>
          <Stops />
        </div>

        <h3 className="mt-14 text-[22px] font-extrabold tracking-[-0.01em]">Chunk size mattered more than the index</h3>
        <p className="mt-1 max-w-[70ch] text-[15px] text-muted-foreground">
          Four settings were compared on the same questions; 500 tokens with a 75-token overlap won. FAISS, flat and graph-based, returned exactly the same rankings as LanceDB on the same vectors.
        </p>
        <div className="mt-5 overflow-hidden rounded-[var(--radius)] border">
          <Table>
            <TableCaption className="sr-only">Chunk size and overlap, in tokens, measured at the top 5</TableCaption>
            <TableHeader>
              <TableRow className="bg-foreground hover:bg-foreground">
                <TableHead className="h-11 pl-4 font-bold text-background">Chunk / overlap</TableHead>
                <TableHead className="h-11 text-right font-bold text-background">Chunks</TableHead>
                <TableHead className="h-11 text-right font-bold text-background">In top 5</TableHead>
                <TableHead className="h-11 pr-4 text-right font-bold text-background"><span className="sm:hidden">MRR</span><span className="hidden sm:inline">Mean reciprocal rank</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sweep.map(([k, v]) => {
                const on = k === def;
                return (
                  <TableRow key={k} className={cn(on && "bg-evidence/60 font-bold hover:bg-evidence")}>
                    <TableCell className="py-3 pl-4 text-[15px]">
                      <span className="inline-flex items-center gap-2">{on && <span aria-hidden className="size-3 rounded-full border-[3px] border-foreground bg-white" />}{k.replace("/", " / ")}{on && <span className="sr-only"> (used)</span>}</span>
                    </TableCell>
                    <TableCell className="tabular py-3 text-right text-[15px]">{num(v.n_chunks)}</TableCell>
                    <TableCell className="tabular py-3 text-right text-[15px]">{pct(v.metrics["@5"].hit)}</TableCell>
                    <TableCell className="tabular py-3 pr-4 text-right text-[15px]">{v.metrics["@5"].mrr.toFixed(3)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Refusals */}
      <section id="refusals" className="wrap mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">Two ways off the line</h2>
        <p className="mt-3 max-w-[66ch] text-[17px] leading-relaxed">
          Two gates stand between a question and a made-up answer. If even the best passage is far from the question (cosine similarity below {A.min_score.toFixed(2)}),
          the service refuses without calling the model at all. Otherwise the model must reply NO_ANSWER when the passages don’t contain the answer.
        </p>
        <div className="mt-8"><GateStrip /></div>
        <dl className="mt-8 divide-y border-y">
          {([
            ["Off-topic questions refused by the similarity gate, with no model call", `${offRefused} of ${off.length}`],
            ["Questions the documents can’t answer, refused by the model’s rule", `${unansRefused} of ${unans.length}`],
            ["Answerable questions wrongly refused", `${falseRefused} of ${A.n_answerable}`],
          ] as const).map(([k, v], i) => (
            <BlurFade key={k} delay={0.06 * i} inView className="flex items-baseline justify-between gap-6 py-4">
              <dt className="text-[16px]">{k}</dt>
              <dd className="tabular shrink-0 text-[22px] font-extrabold">{v}</dd>
            </BlurFade>
          ))}
        </dl>
      </section>

      {/* Answers + timetable */}
      <section className="wrap mt-20 grid scroll-mt-24 gap-14 border-t pt-14 lg:grid-cols-2" aria-label="Answer quality and speed">
        <div>
          <h2 className="text-balance text-[30px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[36px]">What the answers were like</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">
            A second model ({A.judge.replace("openai/", "")}, a different family from the {A.generator.replace("qwen/", "")} that wrote the answers) split each answer into
            claims and checked each one against the passages.
          </p>
          <dl className="mt-6 divide-y border-y">
            {answerFacts.map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-6 py-3.5">
                <dt className="text-[15px]">{k}</dt>
                <dd className="tabular shrink-0 text-[20px] font-extrabold">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[13px] text-muted-foreground">
            Exact match is 0 because answers are full cited sentences, not bare phrases; word overlap with the gold answer is the fairer check. The answer marked wrong
            (BEIR’s metrics) listed one metric beyond the gold list; it was faithful to the passage.
          </p>
        </div>
        <div>
          <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[36px]">Timetable</h2>
          <p className="mt-2 text-[15px] text-muted-foreground">Median and 95th-percentile times. {S.latency_conditions}.</p>
          <div className="mt-6 overflow-hidden rounded-[var(--radius)] border">
            <Table>
              <TableHeader>
                <TableRow className="bg-foreground hover:bg-foreground">
                  <TableHead className="h-11 pl-4 font-bold text-background">Step</TableHead>
                  <TableHead className="h-11 text-right font-bold text-background">Median</TableHead>
                  <TableHead className="h-11 pr-4 text-right font-bold text-background">95th</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timetable.map(([k, p50, p95], i) => (
                  <TableRow key={k} className={i === timetable.length - 1 ? "font-bold" : undefined}>
                    <TableCell className="whitespace-normal py-3 pl-4 text-[15px]">{k}</TableCell>
                    <TableCell className="tabular whitespace-nowrap py-3 text-right text-[15px]">{ms(p50)}</TableCell>
                    <TableCell className="tabular whitespace-nowrap py-3 pr-4 text-right text-[15px]">{ms(p95)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-5 text-[15px] leading-relaxed">
            At this size the search is a plain scan. A synthetic benchmark shows when that stops working: scanning 1 million vectors took {ms(s1m.flat_p95_ms)} at
            the 95th percentile, against {ms(s100k.flat_p95_ms)} for 100,000. With an IVF_PQ index and exact re-ranking of 50× the candidates it took {ms(best(s1m).p95_ms)},
            and found {pct(best(s1m)["recall@10_vs_exact"])} of the true 10 nearest neighbours.
          </p>
          <p className="mt-2 text-[13px] text-muted-foreground">Scale benchmark: {S.scale.data}; {S.scale.hardware}.</p>
        </div>
      </section>

      {/* Cost */}
      <section id="cost" className="wrap mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-balance text-[30px] font-extrabold leading-tight tracking-[-0.02em] sm:text-[40px]">The fare: what it costs a month</h2>
        <p className="mt-3 max-w-[66ch] text-[17px] leading-relaxed">
          The case for self-hosting is the monthly bill. Pick an index size and a query volume; the figures come from the same formula as the repo’s cost model, with
          AWS and Pinecone prices checked on 25 November 2026.
        </p>
        <div className="mt-8"><CostCalc /></div>
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <div>
            <h3 className="text-[20px] font-extrabold">When I would switch back to a managed database</h3>
            <p className="mt-2 text-[16px] leading-relaxed">
              Self-hosting wins by a wide margin against always-on pods at every size, and against serverless at 100,000 to 1 million vectors, where Pinecone’s $50
              monthly minimum dominates. For a large, rarely queried index (10 million vectors, about 100,000 queries a month) serverless is cheaper. So I would switch
              back when the index is large and lightly used, or when the service needs high availability, several regions, an SLA or per-tenant access control and
              nobody owns the on-call.
            </p>
          </div>
          <div>
            <h3 className="text-[20px] font-extrabold">The trade-offs accepted</h3>
            <p className="mt-2 text-[16px] leading-relaxed">
              One node and no replication; backups, upgrades and index tuning are mine; one writer at a time; and chunk size was tuned on the same questions it was
              scored on, so retrieval figures are slightly optimistic.
            </p>
          </div>
        </div>
      </section>

      <section className="wrap mt-20">
        <div className="flex flex-col gap-6 rounded-[var(--radius)] bg-foreground p-7 text-background sm:p-10 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-[56ch] text-[18px] leading-relaxed">
            Every number on this page is read from the repo’s results files, and every model call is in the call log, so the evaluation replays without an API key.
          </p>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Button asChild className="h-12 w-full rounded-full bg-mark sm:w-auto px-6 text-[15px] font-bold text-foreground hover:bg-[#2cc184]">
              <Link href="/questions">Read all 28 questions <ArrowRight aria-hidden /></Link>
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
