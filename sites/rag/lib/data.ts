import summaryJson from "@/public/data/summary.json";

export type Metrics = { hit: number; recall: number; mrr: number; ndcg: number; precision: number; context_precision: number };
export type Passage = { n: number; title: string; page: number | null; doc_id: string | null; text: string; evidence: [number, number][] };
export type Question = {
  id: string; question: string; answerable: boolean; gold: string; evidence: { doc_id: string; quote: string }[];
  answer: string; refused: boolean; refusal_reason: string | null; hit: boolean | null; top_score: number;
  invalid_citations: number[]; faithfulness: number | null; claims_total: number | null; claims_supported: number | null;
  relevance: number | null; correct: boolean | null; judge_rationale: string | null;
  latency_ms: { embed_ms: number; retrieve_ms: number; llm_ms: number; total_ms: number };
  tokens: { prompt: number; completion: number; total: number }; call_id: string | null; passages: Passage[];
};
type ScaleRow = {
  vectors: number; index_build_s: number; disk_mb: number; flat_p50_ms: number; flat_p95_ms: number;
  ivfpq: { nprobes: number; refine_factor: number; p50_ms: number; p95_ms: number; "recall@10_vs_exact": number }[];
};

export const S = summaryJson as unknown as {
  embed_model: string; dim: number; n_docs: number; relevance_rule: string;
  default: { chunk_size: number; chunk_overlap: number; store: string; n_chunks?: number; metrics: Record<string, Metrics> };
  chunk_sweep: Record<string, { n_chunks: number; mean_chunk_tokens: number; metrics: Record<string, Metrics> }>;
  faiss: Record<string, Record<string, Metrics>>;
  topic_filter: Record<string, unknown>;
  top1_scores: { answerable_min: number; answerable_p10: number; answerable_median: number; unanswerable: { id: string; top1: number }[]; answerable: { id: string; top1: number }[] };
  latency_ms: Record<string, { p50: number; p95: number }>;
  latency_conditions: string;
  answers: {
    generator: string; judge: string; k: number; chunking: string; min_score: number; n_questions: number; n_answerable: number;
    n_unanswerable: number; answered_answerable: number; false_refusal_rate: number; faithfulness_mean: number; fully_faithful_share: number;
    relevance_mean_1to5: number; correct_rate_answerable: number; em: number; f1: number; gold_token_recall: number;
    answers_with_valid_citation: number; answers_with_invalid_citation: number;
    latency_ms: { e2e_p50: number; e2e_p95: number; llm_p50: number; llm_p95: number };
    tokens: { generator_total: number; generator_mean_per_answered: number; judge_total: number };
  };
  offtopic: { min_score: number; rows: { question: string; top1_score: number; top1_doc: string; refused_by_gate: boolean }[] };
  scale: { dim: number; queries: number; hardware: string; data: string; rows: ScaleRow[] };
  cost: {
    assumptions: Record<string, unknown> & { lancedb_instance_by_scale: Record<string, [string, number]>; queries_per_month: number; sources: Record<string, string> };
    record_size: { text_bytes: number; metadata_bytes: number; source: string };
    rows: { vectors: number; record_bytes: number; data_gb: number; lancedb: { instance: string; total: number; incremental_if_embedded_in_existing_api_host: number };
      pinecone_serverless: { usage: number; total_with_minimum: number }; pinecone_pods_legacy: { pods_p1x1: number; total: number } }[];
  };
  corpus: { id: string; title: string; topic: string; licence: string; repo: string; sha: string; path: string }[];
  answer_top_scores: { id: string; answerable: boolean; score: number }[];
};

export const REPO = "https://github.com/AdityaKhetarpal/applied-ai-assignment";
export const at = (k: number) => S.default.metrics[`@${k}`];
export const num = (x: number) => x.toLocaleString("en-US");
export const pct = (x: number, d = 0) => `${(Math.round(x * 100 * 10 ** d + 1e-9) / 10 ** d).toFixed(d)}%`;
export const ms = (x: number) => (x >= 100 ? `${num(Math.round(x))} ms` : `${x.toFixed(1)} ms`);
export const usd = (x: number) => `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const docTitle = (id: string | null) => S.corpus.find((d) => d.id === id)?.title ?? id ?? "";

// What happened to one question, in plain words. The four outcomes are the only ones in the evaluation.
export function outcome(q: Pick<Question, "answerable" | "refused" | "correct">) {
  if (!q.answerable) return q.refused ? { key: "refused-ok", text: "Said it's not in the documents, correctly" } : { key: "wrong", text: "Answered a question it couldn't" };
  if (q.refused) return { key: "missed", text: "Said it couldn't find it: the search missed the passage" };
  return q.correct ? { key: "right", text: "Right, with sources" } : { key: "wrong", text: "Matches the passage, but not the expected answer" };
}
