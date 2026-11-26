# Retrieval evaluation

Embedding: `BAAI/bge-small-en-v1.5` (384-d). Questions: 25 answerable (+3 unanswerable, excluded from IR metrics). Relevance: chunk covers >=50% of a labelled evidence span.

## Default config (LanceDB, chunk 500 / overlap 75)

| k | Hit rate | Recall@k | MRR | nDCG@k | Precision@k | Context precision |
|---|---|---|---|---|---|---|
| 1 | 0.600 | 0.600 | 0.600 | 0.600 | 0.600 | 0.600 |
| 3 | 0.760 | 0.760 | 0.673 | 0.663 | 0.267 | 0.673 |
| 5 | 0.960 | 0.960 | 0.717 | 0.732 | 0.200 | 0.717 |
| 10 | 0.960 | 0.960 | 0.717 | 0.747 | 0.108 | 0.714 |

## Chunking sweep (@5)

| size/overlap | chunks | mean tokens | Hit@5 | Recall@5 | MRR | nDCG@5 | Ctx precision |
|---|---|---|---|---|---|---|---|
| 150/25 | 1126 | 118.2 | 0.800 | 0.800 | 0.575 | 0.626 | 0.565 |
| 300/0 | 496 | 255.5 | 0.760 | 0.760 | 0.499 | 0.564 | 0.499 |
| 300/50 | 605 | 228.2 | 0.800 | 0.800 | 0.667 | 0.700 | 0.667 |
| 500/75 | 377 | 368.6 | 0.960 | 0.960 | 0.717 | 0.732 | 0.717 |

## Second store: FAISS on identical vectors (@5)

| store | Hit@5 | MRR | nDCG@5 |
|---|---|---|---|
| LanceDB (flat scan) | 0.960 | 0.717 | 0.732 |
| FAISS flat | 0.960 | 0.717 | 0.732 |
| FAISS hnsw | 0.960 | 0.717 | 0.732 |

**Metadata filter** (topic = gold doc's topic): Hit@5 0.960, MRR 0.717, nDCG@5 0.732.

## Latency (ms)

Conditions: k=5, 377 vectors x 384d, 20 reps x 28 queries, in-process, warm cache, CPU

| stage | p50 | p95 |
|---|---|---|
| embed_query | 21.339 | 29.61 |
| lancedb_search | 11.882 | 15.542 |
| faiss_flat | 0.736 | 1.071 |
| faiss_hnsw | 0.532 | 0.895 |
| lancedb_search_filtered | 8.286 | 10.756 |

## Top-1 similarity (for the no-context threshold)

Answerable: min 0.65154, p10 0.7237, median 0.795. Unanswerable: 0.65735, 0.7141, 0.64189. MIN_SCORE = 0.6.
