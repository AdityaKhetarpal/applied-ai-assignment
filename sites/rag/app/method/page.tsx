import type { Metadata } from "next";
import { REPO, S } from "@/lib/data";

export const metadata: Metadata = {
  title: "How it works",
  description: "The pipeline from document to cited answer, the design choices and their defaults, how each metric is measured, the 20 documents, and the limits.",
  alternates: { canonical: "/method" },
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

export default function Method() {
  const A = S.answers;
  return (
    <div className="wrap">
      <section className="page-head">
        <h1 className="title">How it works</h1>
        <p className="sub">
          A FastAPI service with <code>POST /query</code>, <code>POST /ingest</code> and <code>GET /stats</code>, plus a command-line interface. Everything
          below is in <a href={`${REPO}/tree/main/p1_rag`}>p1_rag</a>.
        </p>
      </section>

      <section className="section">
        <h2>From document to cited answer</h2>
        <ol className="steps">
          {STEPS.map(([name, text]) => (
            <li key={name}><b>{name}</b><span>{text}</span></li>
          ))}
        </ol>
      </section>

      <section className="section">
        <h2>How each number is measured</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Metric definitions">
          <table>
            <thead><tr><th scope="col">Measure</th><th scope="col">Definition</th></tr></thead>
            <tbody>
              <tr><th scope="row">Relevant passage</th><td>A chunk that covers at least half of a hand-labelled evidence quote. Each of the 25 answerable questions has one.</td></tr>
              <tr><th scope="row">Evidence in the top k</th><td>Share of questions with at least one relevant chunk in the top k (hit rate; equal to recall here, with one evidence span per question).</td></tr>
              <tr><th scope="row">Mean reciprocal rank</th><td>Average of 1 / rank of the first relevant chunk; 1.0 means it always ranked first.</td></tr>
              <tr><th scope="row">Faithfulness</th><td>The judge model ({A.judge}) lists the answer&apos;s claims and marks each as supported by the passages or not.</td></tr>
              <tr><th scope="row">Correct</th><td>The judge model compares the answer with the gold answer.</td></tr>
              <tr><th scope="row">Latency</th><td>Measured per stage in process on CPU; free-tier rate-limit waits are logged separately and excluded.</td></tr>
              <tr><th scope="row">Cost</th><td>{String(S.cost.assumptions.region)}. Record size measured on the real table ({S.cost.record_size.source}).</td></tr>
            </tbody>
          </table>
        </div>
        <p className="source">
          No API key? Every model call behind these results is in <code>logs/llm_calls.jsonl</code>, and the client replays an identical request from that log,
          so the evaluation scripts reproduce the committed numbers offline.
        </p>
      </section>

      <section className="section">
        <h2>The 20 documents</h2>
        <p className="sub">Each file is pinned to a commit and checked by SHA-256, so the labelled evidence can&apos;t drift. Files are downloaded, not redistributed.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Corpus">
          <table>
            <thead><tr><th scope="col">Document</th><th scope="col">Topic</th><th scope="col">Licence</th></tr></thead>
            <tbody>
              {S.corpus.map((d) => (
                <tr key={d.id}>
                  <th scope="row"><a href={`https://github.com/${d.repo}/blob/${d.sha}/${d.path}`}>{d.title}</a></th>
                  <td>{d.topic}</td><td>{d.licence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section">
        <h2>Limits</h2>
        <ul className="plain">
          <li>28 questions is a small evaluation; one question moves a rate by 4 points.</li>
          <li>Chunk size was picked on the same questions it was scored on, so retrieval figures are slightly optimistic.</li>
          <li>The judge model grades correctness and faithfulness; it was not itself checked against people on this set.</li>
          <li>Within-document ranking is the weakest part (the evidence ranks first 60% of the time). A cross-encoder re-ranker is the next step.</li>
          <li>Latencies are re-measured on every run and vary; quality metrics replay exactly from the call log.</li>
        </ul>
      </section>

      <section className="section">
        <h2>Run it</h2>
        <pre className="code"><code>{`git clone ${REPO}.git && cd applied-ai-assignment
pip install -r requirements.txt
python p1_rag/scripts/fetch_corpus.py        # 20 pinned documents, SHA-256 checked
cd p1_rag && python -m rag.cli ingest        # ${S.chunk_sweep["500/75"].n_chunks} vectors; run it again and nothing is written
python -m rag.cli query "How many experts do Qwen3 MoE models have?"
uvicorn rag.api:app --port 8000              # POST /query
python -m eval.run_retrieval_eval            # every retrieval number on this site`}</code></pre>
      </section>
    </div>
  );
}
