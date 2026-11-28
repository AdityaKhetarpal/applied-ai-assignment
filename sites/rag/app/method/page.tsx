import type { Metadata } from "next";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BlurFade } from "@/components/magicui/blur-fade";
import { REPO, S } from "@/lib/data";

export const metadata: Metadata = {
  title: "How it works",
  description: "The pipeline from document to cited answer, the design choices and their defaults, how each metric is measured, the 20 documents, and the limits.",
  alternates: { canonical: "/method" },
  openGraph: { title: "How it works · Cost-efficient RAG", description: "From document to cited answer: loading, chunking, embedding, LanceDB retrieval, refusals, and how each metric and cost is measured.", url: "/method", siteName: "Cost-efficient RAG", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

const STEPS = [
  ["Load", "PDFs with pypdf (page numbers kept), HTML with BeautifulSoup (scripts, navigation and figures dropped), Markdown cleaned with regular expressions."],
  ["Chunk", "Whole sentences packed up to 500 tokens of the embedding model's own tokenizer, with a 75-token overlap; exact character offsets kept."],
  ["Embed", "BAAI/bge-small-en-v1.5, 384 dimensions, normalised; questions get bge's query instruction prefix."],
  ["Store", "One LanceDB table: the vector plus document id, type, topic, page and offsets. Chunk ids are deterministic, so ingesting twice writes nothing; a changed document is replaced."],
  ["Retrieve", "Cosine top 5, with an optional pre-filter on document type, topic or id (whitelisted fields only)."],
  ["Gate", "If the best passage scores below 0.60, refuse without calling the model."],
  ["Answer", "Qwen 3.8 27B on Groq reads the numbered passages and must cite one for every sentence, or reply NO_ANSWER."],
  ["Check", "Citations are validated against the passages that were sent; every query logs a JSON line with time per stage, scores and tokens."],
] as const;

const SECTIONS = [["#pipeline", "The pipeline"], ["#measures", "How it’s measured"], ["#documents", "The 20 documents"], ["#limits", "Limits"], ["#run", "Run it"]] as const;

export default function Method() {
  const A = S.answers;
  const metrics: [string, string][] = [
    ["Relevant passage", "A chunk that covers at least half of a hand-labelled evidence quote. Each of the 25 answerable questions has one."],
    ["Evidence in the top k", "Share of questions with at least one relevant chunk in the top k (hit rate; equal to recall here, with one evidence span per question)."],
    ["Mean reciprocal rank", "Average of 1 / rank of the first relevant chunk; 1.0 means it always ranked first."],
    ["Faithfulness", `The judge model (${A.judge}) lists the answer’s claims and marks each as supported by the passages or not.`],
    ["Correct", "The judge model compares the answer with the gold answer."],
    ["Latency", "Measured per stage in process on CPU; free-tier rate-limit waits are logged separately and excluded."],
    ["Cost", `${String(S.cost.assumptions.region)}. Record size measured on the real table (${S.cost.record_size.source}).`],
  ];
  return (
    <div className="wrap pt-10 sm:pt-14">
      <p className="label">Method</p>
      <h1 className="mt-2 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[56px]">How it works</h1>
      <p className="mt-4 max-w-[64ch] text-[17px] leading-relaxed">
        A FastAPI service with <code className="font-mono text-[15px]">POST /query</code>, <code className="font-mono text-[15px]">POST /ingest</code> and{" "}
        <code className="font-mono text-[15px]">GET /stats</code>, plus a command-line interface. Everything below is in{" "}
        <a className="font-semibold text-mark-ink underline underline-offset-4 transition-colors hover:text-foreground hover:decoration-2" href={`${REPO}/tree/main/p1_rag`}>p1_rag</a>.
      </p>
      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
        {SECTIONS.map(([href, label]) => (
          <a key={href} href={href} className="inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold transition-colors hover:bg-secondary">{label}</a>
        ))}
      </nav>

      <section id="pipeline" className="mt-16 scroll-mt-24">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">From document to cited answer</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">Eight stations. The first four run once at ingest; the last four run on every question.</p>
        <ol className="mt-8 max-w-3xl">
          {STEPS.map(([name, text], i) => {
            const last = i === STEPS.length - 1;
            const ingest = i < 4;
            return (
              <li key={name} className={`relative grid grid-cols-[44px_1fr] gap-x-4 ${last ? "" : "pb-8"}`}>
                {!last && <span aria-hidden className={`absolute top-5 bottom-0 left-[19px] w-[6px] ${i === 3 ? "bg-[repeating-linear-gradient(var(--mark)_0_8px,transparent_8px_14px)]" : "bg-mark"}`} />}
                <span aria-hidden className="relative z-10 mt-0.5 grid size-11 place-items-center rounded-full border-[5px] border-foreground bg-white text-[14px] font-extrabold">{i + 1}</span>
                <BlurFade delay={0.04 * i} inView>
                  <p className="flex flex-wrap items-baseline gap-x-3 text-[20px] font-extrabold">{name}
                    <span className="font-mono text-[12px] font-normal uppercase tracking-[0.08em] text-muted-foreground">{ingest ? "at ingest" : "per question"}</span>
                  </p>
                  <p className="mt-1 max-w-[64ch] text-[16px] leading-relaxed">{text}</p>
                </BlurFade>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="measures" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">How each number is measured</h2>
        <dl className="mt-6 divide-y border-y">
          {metrics.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
              <dt className="text-[16px] font-bold">{k}</dt>
              <dd className="text-[16px] leading-relaxed">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 max-w-[72ch] text-[14px] text-muted-foreground">
          No API key? Every model call behind these results is in <code className="font-mono">logs/llm_calls.jsonl</code>, and the client replays an identical
          request from that log, so the evaluation scripts reproduce the committed numbers offline.
        </p>
      </section>

      <section id="documents" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">The 20 documents</h2>
        <p className="mt-2 max-w-[66ch] text-[15px] text-muted-foreground">
          Each file is pinned to a commit and checked by SHA-256, so the labelled evidence can’t drift. Files are downloaded, not redistributed.
        </p>
        <ul className="mt-6 divide-y border-y sm:hidden">
          {S.corpus.map((d) => (
            <li key={d.id} className="py-3">
              <a href={`https://github.com/${d.repo}/blob/${d.sha}/${d.path}`} className="text-[15px] font-semibold underline-offset-4 hover:text-mark-ink hover:underline">{d.title}</a>
              <p className="text-[13px] text-muted-foreground">{d.topic} · {d.licence}</p>
            </li>
          ))}
        </ul>
        <div className="mt-6 hidden overflow-hidden rounded-[var(--radius)] border sm:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-foreground hover:bg-foreground">
                <TableHead className="h-11 pl-4 font-bold text-background">Document</TableHead>
                <TableHead className="h-11 font-bold text-background">Topic</TableHead>
                <TableHead className="h-11 pr-4 font-bold text-background">Licence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {S.corpus.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="whitespace-normal py-3 pl-4 text-[15px]">
                    <a href={`https://github.com/${d.repo}/blob/${d.sha}/${d.path}`} className="font-semibold underline-offset-4 hover:text-mark-ink hover:underline">{d.title}</a>
                  </TableCell>
                  <TableCell className="py-3 text-[15px]">{d.topic}</TableCell>
                  <TableCell className="py-3 pr-4 text-[15px]">{d.licence}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section id="limits" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">Limits</h2>
        <ul className="mt-6 max-w-3xl space-y-3.5">
          {[
            "28 questions is a small evaluation; one question moves a rate by 4 points.",
            "Chunk size was picked on the same questions it was scored on, so retrieval figures are slightly optimistic.",
            "The judge model grades correctness and faithfulness; it was not itself checked against people on this set.",
            "Within-document ranking is the weakest part (the evidence ranks first 60% of the time). A cross-encoder re-ranker is the next step.",
            "Latencies are re-measured on every run and vary; quality metrics replay exactly from the call log.",
          ].map((t) => (
            <li key={t} className="flex gap-3.5 text-[16px] leading-relaxed">
              <span aria-hidden className="mt-[7px] size-3.5 shrink-0 rounded-[3px] border-[3px] border-branch bg-white" />{t}
            </li>
          ))}
        </ul>
      </section>

      <section id="run" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">Run it</h2>
        <pre tabIndex={0} aria-label="Commands to run the service and its evaluation" className="mt-6 overflow-x-auto rounded-[var(--radius)] bg-foreground p-5 font-mono text-[13.5px] leading-relaxed text-white/90">
          <code className="block w-max">{`git clone ${REPO}.git && cd applied-ai-assignment
pip install -r requirements.txt
python p1_rag/scripts/fetch_corpus.py        # 20 pinned documents, SHA-256 checked
cd p1_rag && python -m rag.cli ingest        # ${S.chunk_sweep["500/75"].n_chunks} vectors; run it again and nothing is written
python -m rag.cli query "How many experts do Qwen3 MoE models have?"
uvicorn rag.api:app --port 8000              # POST /query
python -m eval.run_retrieval_eval            # every retrieval number on this site`}</code>
        </pre>
      </section>
    </div>
  );
}
