# Problem 1: Cost-efficient RAG on LanceDB

A question-answering service over 20 public documents (PDF, HTML, Markdown), backed by an embedded
LanceDB table, with retrieval, answer, latency and cost evaluated from code in `eval/`.

![architecture](../docs/architecture_p1.png)

## Run it

```bash
pip install -r ../requirements.txt
python scripts/fetch_corpus.py                       # 20 docs pinned to commit SHAs + sha256 check
python -m rag.cli ingest                             # 500-token chunks, 75 overlap -> 377 vectors
python -m rag.cli ingest                             # idempotent: docs_skipped_unchanged=20, chunks_written=0
python -m rag.cli query "What is a good recipe for chocolate cake?"   # off-topic: refused by the gate, no LLM call
python -m rag.cli query "How many experts do Qwen3 MoE models have?" --k 5 --filter doc_type=pdf
uvicorn rag.api:app --port 8000                      # POST /query {"question", "k", "filters"}; POST /ingest; GET /stats

python -m eval.run_retrieval_eval                    # IR metrics, chunk sweep, FAISS, filter, latency
python -m eval.run_answer_eval                       # faithfulness / relevance / EM / F1 (replays from the call log)
python -m eval.cost_model                            # cost table + query-volume sensitivity
python -m eval.offtopic_probe                        # off-topic questions vs the MIN_SCORE gate
python -m eval.scale_bench                           # synthetic 100K / 1M latency + recall benchmark (~10 min)
```

Every query logs one JSON line (stdout + `logs/rag_queries.jsonl`) with per-stage latency
(`embed_ms`, `retrieve_ms`, `llm_ms`, `total_ms`, plus `wall_ms` including rate-limit waits),
`n_chunks`, `top_score`, refusal reason and prompt/completion tokens.

## Design

| Piece | Choice | Default |
|---|---|---|
| Loaders | `pypdf` (page offsets kept), BeautifulSoup (scripts, nav, figures dropped), Markdown regex clean-up | |
| Chunking | sentence-aware packing to a token budget (bge tokenizer), whole-sentence overlap, exact char offsets | `CHUNK_SIZE=500`, `CHUNK_OVERLAP=75` |
| Embeddings | `BAAI/bge-small-en-v1.5`, 384-d, L2-normalised, bge query instruction prefix | `EMBED_MODEL` |
| Store | LanceDB table: vector + `doc_id`, `doc_type`, `topic`, `page`, `char_start/end`, `doc_hash`, `chunk_cfg` | `LANCEDB_URI` |
| Filter | whitelisted `doc_type`, `topic`, `doc_id`, SQL pre-filter (`WHERE doc_type IN ('pdf')`) | |
| Retrieval | cosine top-k | `TOP_K=5` |
| No-context | gate 1: top-1 cosine < `MIN_SCORE` -> refuse without an LLM call; gate 2: model must output `NO_ANSWER` | `MIN_SCORE=0.60` |
| Answer | Qwen 3.8-27B on Groq, numbered passages, every sentence cited, citations validated | `RAG_MODEL` |
| Idempotency | deterministic chunk ids; unchanged doc (hash + config) skipped; changed doc deleted + `merge_insert` on `chunk_id`; `--prune` | |

## Results (all from `results/`)

**Retrieval** (25 answerable questions, relevance = chunk covers >= 50% of a hand-labelled evidence quote):

| k | Hit rate | Recall@k | MRR | nDCG@k | Context precision |
|---|---|---|---|---|---|
| 1 | 0.600 | 0.600 | 0.600 | 0.600 | 0.600 |
| 3 | 0.760 | 0.760 | 0.673 | 0.663 | 0.673 |
| **5** | **0.960** | **0.960** | **0.717** | **0.732** | **0.717** |
| 10 | 0.960 | 0.960 | 0.717 | 0.747 | 0.714 |

Chunking sweep @5: 150/25 Hit 0.80, MRR 0.575 · 300/0 Hit 0.76, MRR 0.499 · 300/50 Hit 0.80, MRR 0.667 ·
**500/75 Hit 0.96, MRR 0.717** (picked). FAISS flat and HNSW on the same vectors return identical metrics.
A `topic` filter set to the gold document's topic changes nothing at 500/75 (the right document already ranks
first for every question) and lifted Hit@5 from 0.80 to 0.84 at 300/50.

**Answers** (28 questions, generator `qwen/qwen3.8-27b`, judge `openai/gpt-oss-20b`):

| Metric | Value |
|---|---|
| Faithfulness (supported claims / claims, LLM judge) | 1.000 on 24 answered; 100% fully faithful |
| Answer relevance (1-5, LLM judge) | 4.84 |
| Correct vs gold (LLM judge) | 92% (23/25) |
| EM / F1 / gold-token recall | 0.000 / 0.417 / 0.898 (answers are full cited sentences) |
| Unanswerable correctly refused | 3/3 (all by the model's NO_ANSWER rule) |
| Off-topic probes refused by the cosine gate (no LLM call) | 4/4, top-1 scores 0.49-0.60 (`results/offtopic_probe.json`) |
| False refusals on answerable | 1/25 (q21: evidence not retrieved) |
| Answers with a valid citation | 100%, 0 invalid citations |

**Latency** (377 vectors x 384-d, k=5, CPU, 20 reps x 28 queries): query embedding p50 21.3 / p95 29.6 ms;
LanceDB search p50 11.9 / p95 15.5 ms; FAISS flat p50 0.74 / p95 1.07 ms. End-to-end with the LLM:
p50 792 ms, p95 1173 ms (free-tier rate-limit waits excluded and logged separately). Quality metrics replay
exactly from the call log; latencies are re-measured on every run and vary (a replay on the same machine gave e2e p95 1455 ms).
Scale benchmark (`results/scale_benchmark.json`; synthetic 384-d vectors in 2,000 clusters, 100 queries, 2 vCPU):

| Vectors | Flat scan p50 / p95 | IVF_PQ nprobes 20, refine 10: p95, recall@10 | IVF_PQ nprobes 20, refine 50: p50 / p95, recall@10 | Index build |
|---|---|---|---|---|
| 100K | 171 / 198 ms | 9.4 ms, 0.999 | 11.3 / 14.7 ms, 0.999 | 63 s |
| 1M | 1,731 / 1,864 ms | 9.5 ms, 0.804 | 12.0 / 15.7 ms, 1.000 | 101 s |

At 1M vectors a flat scan is too slow and IVF_PQ is required. Recall at refine 10 plateaued near 0.80
whatever nprobes was, so PQ compression (not cluster probing) was the limit; re-ranking 50x candidates
with exact distances restores recall 1.000 for about 4 ms. A first attempt with uniform random vectors
gave recall 0.17, because uniform data has no neighbourhoods; it was replaced by clustered data.

**Cost** (`results/cost_comparison.md`, 100K queries/month, prices checked 2026-11-25):

| Vectors | LanceDB, dedicated VM | LanceDB inside the existing API host | Pinecone serverless | Pinecone pods (legacy) |
|---|---|---|---|---|
| 100K | $26.14 | $1.61 | $50.00 (minimum; usage $0.75) | $81.03 |
| 1M | $40.80 | $1.67 | $50.00 (minimum; usage $7.49) | $81.03 |
| 10M | $83.84 | $5.66 | $74.88 | $405.15 |

At 10M vectors serverless costs $50 / $75 / $514 / $4,908 a month at 10K / 100K / 1M / 10M queries, against a flat $84 for LanceDB.

## Discussion

**Was retrieval or generation the weak link?** Retrieval. Of 25 answerable questions, 24 had their evidence
in the top 5 and the generator answered 23 of those correctly and 100% faithfully. The one retrieval miss
(q21, BGE-M3's "three Ms") became a correct refusal, not a hallucination. The other miss was q23, where the
answer listed MRR alongside the gold metrics; the judge marked that incorrect against the gold answer, though
it was faithful to the passage. Within-document ranking is the remaining weakness: Hit@1 is only 0.60, so k=5
matters, and a cross-encoder re-ranker is the next improvement.

**When would I switch back to a managed DB?** The cost case is real but not universal. Self-hosting wins by a
wide margin against always-on pods at every scale, and against serverless at 100K-1M vectors, where the $50
minimum dominates. For a large, lightly queried index (10M vectors, ~100K queries/month) serverless is about
$9/month cheaper than a dedicated VM. So I would switch back when the index is large and queried rarely, or
when HA / multi-region / SLAs / multi-tenant access control are needed and nobody owns the on-call.

**Trade-offs accepted.** Single node, no replication; I own backups (S3 copy in the cost model), upgrades and
index tuning (IVF_PQ partitions / nprobes / refine factor); one writer at a time; ~11 ms LanceDB search
overhead versus raw FAISS at this size; chunk size tuned on the evaluation questions (slightly optimistic).

## Files

`rag/` service code · `eval/questions.yaml` 28 labelled questions (25 answerable with evidence quotes, 3
near-miss unanswerable) · `eval/metrics.py` metric definitions · `results/` every number above ·
`corpus/manifest.yaml` sources, pinned SHAs and licences (`corpus/checksums.json` = sha256).
