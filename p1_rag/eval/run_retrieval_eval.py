"""Retrieval evaluation (no LLM calls, fully deterministic).

Produces results/retrieval_metrics.json and results/retrieval_metrics.md with:
  1. IR metrics @k in {1,3,5,10} for the default config (LanceDB, 300/50)
  2. a chunking sweep (size/overlap) -> what degrades at other settings
  3. FAISS flat + HNSW on the *same* vectors (bonus second store)
  4. metadata-filter experiment: restricting search to the gold document's topic
  5. top-1 similarity distribution for answerable vs unanswerable (-> MIN_SCORE choice)
  6. retrieval latency p50/p95 (query embedding and vector search timed separately)

Run from p1_rag/:  python -m eval.run_retrieval_eval [--reps 20]
"""
from __future__ import annotations

import argparse
import json
import platform
import statistics
import time
from pathlib import Path

import yaml

from rag.cli import load_manifest
from rag.config import get_settings
from rag.embedder import get_embedder
from rag.faiss_store import FaissStore
from rag.loaders import iter_corpus
from rag.store import LanceStore

from .metrics import covers, locate, percentile, retrieval_metrics

P1 = Path(__file__).resolve().parents[1]
RESULTS = P1 / "results"
KS = (1, 3, 5, 10)
SWEEP = [(150, 25), (300, 0), (300, 50), (500, 75)]
DEFAULT = (500, 75)


def load_questions():
    return yaml.safe_load((P1 / "eval" / "questions.yaml").read_text())["questions"]


def evidence_spans(questions, docs):
    spans = {}
    for q in questions:
        out = []
        for ev in q["evidence"]:
            sp = locate(docs[ev["doc_id"]].text, ev["quote"])
            if sp is None:
                raise ValueError(f"evidence not found for {q['id']}: {ev['quote'][:60]}")
            out.append((ev["doc_id"], sp[0], sp[1]))
        spans[q["id"]] = out
    return spans


def evaluate(search_fn, questions, spans, rows_df, k_max=10, filters_for=None):
    """search_fn(question_text, k, filters) -> list[Hit]. Returns per-question + mean metrics."""
    all_chunks = list(zip(rows_df["doc_id"], rows_df["char_start"], rows_df["char_end"]))
    per_q, by_k = [], {k: [] for k in KS}
    for q in questions:
        ev = spans[q["id"]]
        if not ev:
            continue
        n_rel_index = sum(any(covers(c, e) for e in ev) for c in all_chunks)
        filters = filters_for(q) if filters_for else None
        hits = search_fn(q["question"], k_max, filters)
        retrieved = [(h.doc_id, h.char_start, h.char_end) for h in hits]
        row = {"id": q["id"], "n_relevant_in_index": n_rel_index,
               "top_docs": [h.doc_id for h in hits[:5]], "top_scores": [h.score for h in hits[:5]]}
        for k in KS:
            m = retrieval_metrics(retrieved, ev, n_rel_index, k)
            by_k[k].append(m)
            row[f"@{k}"] = m
        per_q.append(row)
    summary = {}
    for k in KS:
        summary[f"@{k}"] = {name: round(statistics.mean(m[name] for m in by_k[k]), 4)
                            for name in ("hit", "recall", "mrr", "ndcg", "precision", "context_precision")}
    return summary, per_q


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reps", type=int, default=20, help="repetitions per query for latency")
    args = ap.parse_args()

    base = get_settings()
    emb = get_embedder(base.embed_model, base.query_instruction)
    manifest = load_manifest(base.manifest_path)
    docs_list = iter_corpus(base.corpus_dir, manifest)
    docs = {d.doc_id: d for d in docs_list}
    questions = load_questions()
    spans = evidence_spans(questions, docs)
    answerable = [q for q in questions if q["evidence"]]
    out = {"embed_model": base.embed_model, "dim": emb.dim, "n_questions": len(questions),
           "n_answerable": len(answerable), "n_docs": len(docs), "k_values": list(KS),
           "relevance_rule": "chunk covers >=50% of a labelled evidence span",
           "hardware": f"{platform.machine()} {platform.processor() or ''} {platform.system()} (CPU only)".strip()}

    # 1 + 2: chunking sweep (LanceDB). Each config gets its own table; ingest is idempotent.
    sweep, stores = {}, {}
    for size, overlap in SWEEP:
        s = get_settings(chunk_size=size, chunk_overlap=overlap)
        name = base.table_name if (size, overlap) == DEFAULT else f"chunks_{size}_{overlap}"
        store = LanceStore(s, emb, table_name=name)
        ing = store.ingest(docs_list)
        rows = store.all_rows(["chunk_id", "doc_id", "char_start", "char_end", "n_tokens", "vector",
                               "title", "doc_type", "topic", "page", "text"])
        summ, per_q = evaluate(lambda t, k, f, st=store: st.search(t, k, f)[0], questions, spans, rows)
        sweep[f"{size}/{overlap}"] = {"n_chunks": len(rows),
                                      "mean_chunk_tokens": round(float(rows["n_tokens"].mean()), 1),
                                      "metrics": summ}
        stores[(size, overlap)] = (store, rows, per_q)
        print(f"chunk {size}/{overlap}: {len(rows)} chunks  @5 {summ['@5']}  (ingest {ing['seconds']}s)")
    out["chunk_sweep"] = sweep

    store, rows, per_q = stores[DEFAULT]
    out["default"] = {"chunk_size": DEFAULT[0], "chunk_overlap": DEFAULT[1], "store": "lancedb",
                      "metrics": sweep[f"{DEFAULT[0]}/{DEFAULT[1]}"]["metrics"], "per_question": per_q}

    # 3: FAISS on identical vectors
    faiss_res = {}
    fstores = {kind: FaissStore(rows, kind) for kind in ("flat", "hnsw")}
    for kind, fs in fstores.items():
        summ, _ = evaluate(lambda t, k, f, fs=fs: fs.search_vector(emb.embed_query(t), k, f),
                           questions, spans, rows)
        faiss_res[kind] = summ
    out["faiss"] = faiss_res

    # 4: metadata filter experiment: restrict to the gold document's topic
    topic_of = {d: docs[d].meta.get("topic") for d in docs}
    summ_f, _ = evaluate(lambda t, k, f: store.search(t, k, f)[0], questions, spans, rows,
                         filters_for=lambda q: {"topic": topic_of[q["evidence"][0]["doc_id"]]})
    out["topic_filter"] = {"description": "same queries, search restricted with where topic = <gold doc topic>",
                           "metrics": summ_f}

    # 5: top-1 score distribution (answerable vs unanswerable) for the no-context threshold
    top1 = {"answerable": [], "unanswerable": []}
    for q in questions:
        hits, _ = store.search(q["question"], 1)
        top1["answerable" if q["evidence"] else "unanswerable"].append(
            {"id": q["id"], "top1": hits[0].score if hits else None})
    ans = [x["top1"] for x in top1["answerable"]]
    un = [x["top1"] for x in top1["unanswerable"]]
    out["top1_scores"] = {"answerable_min": min(ans), "answerable_p10": round(percentile(ans, 0.10), 4),
                          "answerable_median": round(statistics.median(ans), 4),
                          "unanswerable": top1["unanswerable"], "answerable": top1["answerable"],
                          "min_score_setting": base.min_score}

    # 6: latency
    qtexts = [q["question"] for q in questions]
    qvecs = [emb.embed_query(t) for t in qtexts]                       # warm-up + cache vectors
    for v in qvecs[:5]:
        store.search_vector(v, base.top_k)
    lat = {"embed_query": [], "lancedb_search": [], "faiss_flat": [], "faiss_hnsw": [],
           "lancedb_search_filtered": []}
    for _ in range(args.reps):
        for t, v in zip(qtexts, qvecs):
            t0 = time.perf_counter(); emb.embed_query(t); lat["embed_query"].append((time.perf_counter() - t0) * 1000)
            t0 = time.perf_counter(); store.search_vector(v, base.top_k); lat["lancedb_search"].append((time.perf_counter() - t0) * 1000)
            t0 = time.perf_counter(); store.search_vector(v, base.top_k, {"doc_type": "md"})
            lat["lancedb_search_filtered"].append((time.perf_counter() - t0) * 1000)
            lat["faiss_flat"].append(fstores["flat"].timed_search(v, base.top_k)[1])
            lat["faiss_hnsw"].append(fstores["hnsw"].timed_search(v, base.top_k)[1])
    out["latency_ms"] = {name: {"n": len(v), "p50": round(percentile(v, 0.5), 3), "p95": round(percentile(v, 0.95), 3),
                                "mean": round(statistics.mean(v), 3)} for name, v in lat.items()}
    out["latency_ms"]["retrieval_total_p50_est"] = round(out["latency_ms"]["embed_query"]["p50"]
                                                          + out["latency_ms"]["lancedb_search"]["p50"], 3)
    out["latency_conditions"] = (f"k={base.top_k}, {len(rows)} vectors x {emb.dim}d, {args.reps} reps x "
                                 f"{len(qtexts)} queries, in-process, warm cache, CPU")

    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "retrieval_metrics.json").write_text(json.dumps(out, indent=2))
    (RESULTS / "retrieval_metrics.md").write_text(render_md(out))
    print(json.dumps({k: out[k] for k in ("faiss", "topic_filter", "latency_ms")}, indent=2))
    print("default @5:", out["default"]["metrics"]["@5"])


def render_md(o: dict) -> str:
    L = ["# Retrieval evaluation", "",
         f"Embedding: `{o['embed_model']}` ({o['dim']}-d). Questions: {o['n_answerable']} answerable "
         f"(+{o['n_questions'] - o['n_answerable']} unanswerable, excluded from IR metrics). "
         f"Relevance: {o['relevance_rule']}.", "",
         "## Default config (LanceDB, chunk 500 / overlap 75)", "",
         "| k | Hit rate | Recall@k | MRR | nDCG@k | Precision@k | Context precision |",
         "|---|---|---|---|---|---|---|"]
    for k in o["k_values"]:
        m = o["default"]["metrics"][f"@{k}"]
        L.append(f"| {k} | {m['hit']:.3f} | {m['recall']:.3f} | {m['mrr']:.3f} | {m['ndcg']:.3f} | "
                 f"{m['precision']:.3f} | {m['context_precision']:.3f} |")
    L += ["", "## Chunking sweep (@5)", "", "| size/overlap | chunks | mean tokens | Hit@5 | Recall@5 | MRR | nDCG@5 | Ctx precision |",
          "|---|---|---|---|---|---|---|---|"]
    for cfg, r in o["chunk_sweep"].items():
        m = r["metrics"]["@5"]
        L.append(f"| {cfg} | {r['n_chunks']} | {r['mean_chunk_tokens']} | {m['hit']:.3f} | {m['recall']:.3f} | "
                 f"{m['mrr']:.3f} | {m['ndcg']:.3f} | {m['context_precision']:.3f} |")
    L += ["", "## Second store: FAISS on identical vectors (@5)", "", "| store | Hit@5 | MRR | nDCG@5 |", "|---|---|---|---|"]
    m = o["default"]["metrics"]["@5"]
    L.append(f"| LanceDB (flat scan) | {m['hit']:.3f} | {m['mrr']:.3f} | {m['ndcg']:.3f} |")
    for kind, s in o["faiss"].items():
        L.append(f"| FAISS {kind} | {s['@5']['hit']:.3f} | {s['@5']['mrr']:.3f} | {s['@5']['ndcg']:.3f} |")
    tf = o["topic_filter"]["metrics"]["@5"]
    L += ["", f"**Metadata filter** (topic = gold doc's topic): Hit@5 {tf['hit']:.3f}, MRR {tf['mrr']:.3f}, nDCG@5 {tf['ndcg']:.3f}.", "",
          "## Latency (ms)", "", f"Conditions: {o['latency_conditions']}", "", "| stage | p50 | p95 |", "|---|---|---|"]
    for name, v in o["latency_ms"].items():
        if isinstance(v, dict):
            L.append(f"| {name} | {v['p50']} | {v['p95']} |")
    t = o["top1_scores"]
    L += ["", "## Top-1 similarity (for the no-context threshold)", "",
          f"Answerable: min {t['answerable_min']}, p10 {t['answerable_p10']}, median {t['answerable_median']}. "
          f"Unanswerable: {', '.join(str(x['top1']) for x in t['unanswerable'])}. MIN_SCORE = {t['min_score_setting']}.", ""]
    return "\n".join(L)


if __name__ == "__main__":
    main()
