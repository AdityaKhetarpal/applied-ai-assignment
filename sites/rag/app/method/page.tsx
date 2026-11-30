import type { Metadata } from "next";
import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BlurFade } from "@/components/magicui/blur-fade";
import { REPO, S } from "@/lib/data";

export const metadata: Metadata = {
  title: "How I built it",
  description: "How the tool works step by step, from the 20 documents to an answer with sources, how I checked the results, and how to run it yourself.",
  alternates: { canonical: "/method" },
  openGraph: { title: "How I built it · Cost-efficient RAG", description: "Six steps from documents to an answer with sources, how I checked the results, and how to run it.", url: "/method", siteName: "Cost-efficient RAG", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

const nPieces = S.chunk_sweep[`${S.default.chunk_size}/${S.default.chunk_overlap}`].n_chunks;

const STEPS = [
  ["Collect the documents", `I picked ${S.n_docs} public AI documents (research papers, project READMEs and docs pages) as PDF, HTML and Markdown. Each one is pinned to an exact version, so the test can’t change under me.`],
  ["Clean and split", `I pull out the text, drop menus and scripts, and split it into pieces of about ${S.default.chunk_size} tokens, with a small overlap so a sentence on the edge isn’t lost. That gives ${nPieces} pieces.`],
  ["Turn pieces into numbers", "A small free model (bge-small) turns each piece into a list of numbers that captures its meaning. Pieces that mean similar things get similar numbers."],
  ["Store them in LanceDB", "The pieces and their numbers go into one LanceDB table, which is just a folder of files inside the app. Running this step again doesn’t create duplicates."],
  ["Search and check", `A question is turned into numbers the same way, and LanceDB finds the ${S.answers.k} closest pieces. If even the best one is a weak match, the tool stops and says it can’t help, without calling the AI.`],
  ["Answer with sources", "An AI model (Qwen, on Groq’s free tier) reads those pieces and writes the answer, with a piece number after every sentence. If the pieces don’t contain the answer, it has to say so."],
] as const;

const SECTIONS = [["#steps", "The steps"], ["#checks", "How I checked it"], ["#documents", "The 20 documents"], ["#run", "Run it yourself"]] as const;

export default function Method() {
  const checks: [string, string][] = [
    ["Did the search find it?", `For every question I marked the sentence that answers it. The search counts as a hit if one of the ${S.answers.k} pieces contains it.`],
    ["Is the answer right?", "A second AI model, from a different company (OpenAI’s open gpt-oss), compares the answer with the answer I expected."],
    ["Is it true to the sources?", "The same model checks each statement in the answer against the pieces it was given."],
    ["Does it know when to stop?", `I included ${S.answers.n_unanswerable} questions the documents don’t answer and ${S.offtopic.rows.length} off-topic ones, and checked that it refused all of them.`],
    ["What does it cost?", "I used public AWS and Pinecone prices, checked on 25 November 2026, and the real size of each stored piece."],
  ];
  return (
    <div className="wrap pt-10 sm:pt-14">
      <p className="label">Behind the project</p>
      <h1 className="mt-2 text-[40px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[56px]">How I built it</h1>
      <p className="mt-4 max-w-[64ch] text-[17px] leading-relaxed">
        It’s a small Python app. You can ask it questions from the command line or through a simple web API built with FastAPI. All the code is in the{" "}
        <a className="font-semibold text-mark-ink underline underline-offset-4 transition-colors hover:text-foreground hover:decoration-2" href={`${REPO}/tree/main/p1_rag`}>p1_rag</a> folder.
      </p>
      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
        {SECTIONS.map(([href, label]) => (
          <a key={href} href={href} className="inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold transition-colors hover:bg-secondary">{label}</a>
        ))}
      </nav>

      <section id="steps" className="mt-16 scroll-mt-24">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">From documents to an answer</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">Six steps. The first four happen once, when I load the documents. The last two happen for every question.</p>
        <ol className="mt-8 max-w-3xl">
          {STEPS.map(([name, text], i) => {
            const last = i === STEPS.length - 1;
            const setup = i < 4;
            return (
              <li key={name} className={`relative grid grid-cols-[44px_1fr] gap-x-4 ${last ? "" : "pb-8"}`}>
                {!last && <span aria-hidden className={`absolute top-5 bottom-0 left-[19px] w-[6px] ${i === 3 ? "bg-[repeating-linear-gradient(var(--mark)_0_8px,transparent_8px_14px)]" : "bg-mark"}`} />}
                <span aria-hidden className="relative z-10 mt-0.5 grid size-11 place-items-center rounded-full border-[5px] border-foreground bg-white text-[14px] font-extrabold">{i + 1}</span>
                <BlurFade delay={0.04 * i} inView>
                  <p className="flex flex-wrap items-baseline gap-x-3 text-[20px] font-extrabold">{name}
                    <span className="font-mono text-[12px] font-normal uppercase tracking-[0.08em] text-muted-foreground">{setup ? "once" : "every question"}</span>
                  </p>
                  <p className="mt-1 max-w-[64ch] text-[16px] leading-relaxed">{text}</p>
                </BlurFade>
              </li>
            );
          })}
        </ol>
      </section>

      <section id="checks" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">How I checked it</h2>
        <dl className="mt-6 divide-y border-y">
          {checks.map(([k, v]) => (
            <div key={k} className="grid gap-1 py-4 sm:grid-cols-[240px_1fr] sm:gap-6">
              <dt className="text-[16px] font-bold">{k}</dt>
              <dd className="text-[16px] leading-relaxed">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 max-w-[72ch] text-[14px] text-muted-foreground">
          Every AI call is saved in <code className="font-mono">logs/llm_calls.jsonl</code>, so the test reruns with the same results even without an API key.
          What it still can’t do well is on the <Link href="/#next" className="font-semibold text-mark-ink underline underline-offset-4">home page</Link>.
        </p>
      </section>

      <section id="documents" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">The 20 documents</h2>
        <p className="mt-2 max-w-[66ch] text-[15px] text-muted-foreground">
          All public, each linked to the exact version I used. The script downloads them; the repo doesn’t copy them.
        </p>
        <ul className="mt-6 divide-y border-y sm:hidden">
          {S.corpus.map((d) => (
            <li key={d.id} className="py-3">
              <a href={`https://github.com/${d.repo}/blob/${d.sha}/${d.path}`} className="text-[15px] font-semibold underline-offset-4 hover:text-mark-ink hover:underline">{d.title}</a>
              <p className="text-[13px] text-muted-foreground">{d.topic} ⋅ {d.licence}</p>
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

      <section id="run" className="mt-20 scroll-mt-24 border-t pt-14">
        <h2 className="text-[30px] font-extrabold tracking-[-0.02em] sm:text-[40px]">Run it yourself</h2>
        <pre tabIndex={0} aria-label="Commands to run the tool" className="mt-6 overflow-x-auto rounded-[var(--radius)] bg-foreground p-5 font-mono text-[13.5px] leading-relaxed text-white/90">
          <code className="block w-max">{`git clone ${REPO}.git && cd applied-ai-assignment
pip install -r requirements.txt
python p1_rag/scripts/fetch_corpus.py      # download the 20 documents
cd p1_rag && python -m rag.cli ingest      # split, embed and store them
python -m rag.cli query "How many experts do Qwen3 MoE models have?"`}</code>
        </pre>
      </section>
    </div>
  );
}
