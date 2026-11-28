import Link from "next/link";
import Vanta from "@/components/Vanta";
import Reading from "@/components/Reading";
import CostCalc from "@/components/CostCalc";
import { GateLine, HitBars } from "@/components/Charts";
import questionsJson from "@/public/data/questions.json";
import { REPO, S, at, ms, num, pct, type Question } from "@/lib/data";

const Q = questionsJson as unknown as Question[];

const LD = {
  "@context": "https://schema.org", "@type": "SoftwareSourceCode",
  name: "Cost-efficient RAG on LanceDB",
  description: "A retrieval-augmented question-answering service over 20 public AI documents on an embedded LanceDB table, evaluated for retrieval, faithfulness, refusals, latency and monthly cost.",
  url: "https://cost-efficient-rag.vercel.app", codeRepository: REPO, programmingLanguage: "Python",
  keywords: ["RAG", "LanceDB", "FAISS", "bge-small-en-v1.5", "FastAPI", "retrieval evaluation", "vector database cost"],
  author: { "@type": "Person", name: "Aditya Khetarpal", url: "https://www.linkedin.com/in/adityakhetarpal" },
};

export default function Home() {
  const A = S.answers;
  const ans = Q.filter((q) => q.answerable);
  const right = ans.filter((q) => !q.refused && q.correct).length;
  const unans = Q.filter((q) => !q.answerable);
  const unansRefused = unans.filter((q) => q.refused).length;
  const hero = Q.find((q) => q.id === "q18")!;
  const hits5 = ans.filter((q) => q.hit).length;
  const rightWhenHit = ans.filter((q) => q.hit && !q.refused && q.correct).length;
  const nChunks = S.chunk_sweep[`${S.default.chunk_size}/${S.default.chunk_overlap}`].n_chunks;
  const sweep = Object.entries(S.chunk_sweep);
  const offRefused = S.offtopic.rows.filter((r) => r.refused_by_gate).length;
  const L = S.latency_ms;
  const [s100k, s1m] = S.scale.rows;
  const best = (r: typeof s1m) => r.ivfpq.find((v) => v.refine_factor === 50)!;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
      <section className="hero">
        <Vanta />
        <div className="wrap hero-in">
          <h1 className="display">
            It answered {right} of {ans.length} questions right, cited a passage for every sentence, and refused all {unans.length} that
            its documents couldn&apos;t answer.
          </h1>
          <p className="lead">
            A question-answering service over {S.n_docs} public AI documents, built on a LanceDB table that runs inside the app instead
            of a paid vector database. The weak link was retrieval, not the model: the right passage came first only {pct(at(1).hit)} of
            the time, so the model reads the top {A.k}. Here is one question from the evaluation, as it ran.
          </p>
        </div>
        <div className="wrap">
          <Reading q={hero} nChunks={nChunks} />
        </div>
      </section>

      <div className="wrap">
        <section className="section">
          <h2>Where the right passage ranks</h2>
          <div className="split">
            <div className="prose">
              <p>
                For {hits5} of {ans.length} questions the labelled evidence was in the top {A.k}, and the model answered {rightWhenHit} of those {hits5} correctly.
                The one question whose evidence wasn&apos;t retrieved (what the three Ms in BGE-M3 stand for) became an honest &ldquo;I couldn&apos;t find
                that&rdquo; rather than a made-up answer.
              </p>
              <p>
                Chunk size mattered more than anything else. Four settings were compared on the same questions; 500 tokens with a 75-token overlap
                won. FAISS, flat and graph-based, returned exactly the same rankings as LanceDB on the same vectors.
              </p>
            </div>
            <HitBars />
          </div>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Chunk size comparison">
            <table>
              <caption>Chunk size and overlap, in tokens, measured at the top 5</caption>
              <thead><tr><th scope="col">Chunk / overlap</th><th scope="col">Chunks</th><th scope="col">Evidence in top 5</th><th scope="col">Mean reciprocal rank</th></tr></thead>
              <tbody>
                {sweep.map(([k, v]) => (
                  <tr key={k} className={k === `${S.default.chunk_size}/${S.default.chunk_overlap}` ? "on" : undefined}>
                    <th scope="row">{k.replace("/", " / ")}</th><td>{num(v.n_chunks)}</td><td>{pct(v.metrics["@5"].hit)}</td><td>{v.metrics["@5"].mrr.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="section">
          <h2>Knowing when to say no</h2>
          <p className="sub">
            Two gates stand between a question and a made-up answer. If even the best passage is far from the question (cosine similarity below{" "}
            {A.min_score.toFixed(2)}), the service refuses without calling the model at all. Otherwise the model must reply NO_ANSWER when the passages
            don&apos;t contain the answer.
          </p>
          <GateLine />
          <dl className="facts">
            <div><dt>Off-topic questions refused by the similarity gate, with no model call</dt><dd>{offRefused} of {S.offtopic.rows.length}</dd></div>
            <div><dt>Questions the documents can&apos;t answer, refused by the model&apos;s rule</dt><dd>{unansRefused} of {unans.length}</dd></div>
            <div><dt>Answerable questions wrongly refused</dt><dd>{Math.round(A.false_refusal_rate * A.n_answerable)} of {A.n_answerable}</dd></div>
          </dl>
        </section>

        <section className="section">
          <h2>What the answers were like</h2>
          <p className="sub">
            A second model ({A.judge.replace("openai/", "")}, a different family from the {A.generator.replace("qwen/", "")} that wrote the answers) split each
            answer into claims and checked each one against the passages.
          </p>
          <dl className="facts">
            <div><dt>Claims supported by the passages (faithfulness), across {A.answered_answerable} answers</dt><dd>{pct(A.faithfulness_mean)}</dd></div>
            <div><dt>Answers whose citations all point to a real passage</dt><dd>{pct(A.answers_with_valid_citation)}</dd></div>
            <div><dt>Correct against the hand-written gold answer</dt><dd>{right} of {ans.length}</dd></div>
            <div><dt>Relevance to the question, out of 5</dt><dd>{A.relevance_mean_1to5.toFixed(2)}</dd></div>
            <div><dt>Gold-answer words that appear in the answer</dt><dd>{pct(A.gold_token_recall)}</dd></div>
          </dl>
          <p className="source">
            Exact match is 0 because answers are full cited sentences, not bare phrases; word overlap with the gold answer is the fairer check.
            The answer marked wrong (BEIR&apos;s metrics) listed one metric beyond the gold list; it was faithful to the passage.
          </p>
        </section>

        <section className="section">
          <h2>Fast enough, and what changes at a million vectors</h2>
          <div className="split">
            <dl className="facts tight">
              <div><dt>Embedding the question (median)</dt><dd>{ms(L.embed_query.p50)}</dd></div>
              <div><dt>LanceDB search over {nChunks} passages (median)</dt><dd>{ms(L.lancedb_search.p50)}</dd></div>
              <div><dt>Question to answer, including the model (median / 95th percentile)</dt><dd>{ms(A.latency_ms.e2e_p50)} / {ms(A.latency_ms.e2e_p95)}</dd></div>
            </dl>
            <div className="prose">
              <p>
                At this size the search is a plain scan. A synthetic benchmark at scale shows when that stops working: scanning 1 million vectors took{" "}
                {ms(s1m.flat_p95_ms)} at the 95th percentile, against {ms(s100k.flat_p95_ms)} for 100,000. With an IVF_PQ index and exact re-ranking of 50×
                the candidates it took {ms(best(s1m).p95_ms)}, and found {pct(best(s1m)["recall@10_vs_exact"])} of the true 10 nearest neighbours.
              </p>
              <p className="source">Latency: {S.latency_conditions}. Scale benchmark: {S.scale.data}; {S.scale.hardware}.</p>
            </div>
          </div>
        </section>

        <section className="section">
          <h2>What it costs</h2>
          <p className="sub">
            The case for self-hosting is the monthly bill. Pick an index size and a query volume; the figures come from the same formula as the
            repo&apos;s cost model, with AWS and Pinecone prices checked on 25 November 2026.
          </p>
          <CostCalc />
          <div className="prose wide">
            <h3>When I would switch back to a managed database</h3>
            <p>
              Self-hosting wins by a wide margin against always-on pods at every size, and against serverless at 100,000 to 1 million vectors, where
              Pinecone&apos;s $50 monthly minimum dominates. For a large, rarely queried index (10 million vectors, about 100,000 queries a month)
              serverless is cheaper. So I would switch back when the index is large and lightly used, or when the service needs high availability,
              several regions, an SLA or per-tenant access control and nobody owns the on-call.
            </p>
            <p>
              The trade-offs accepted: one node and no replication; backups, upgrades and index tuning are mine; one writer at a time; and chunk size was
              tuned on the same questions it was scored on, so retrieval figures are slightly optimistic.
            </p>
          </div>
        </section>

        <section className="section">
          <div className="callout">
            <p>
              Every number on this page is read from the repo&apos;s results files, and every model call is in the call log, so the evaluation replays
              without an API key. Read each of the 28 questions with the passages the model saw, or see how the pipeline is built.
            </p>
            <p className="actions">
              <Link className="btn" href="/questions">Read all 28 questions</Link>
              <Link className="btn ghost" href="/method">See how it works</Link>
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
