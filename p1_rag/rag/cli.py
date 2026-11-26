"""Command line interface.

  python -m rag.cli ingest [--corpus DIR] [--prune]        # idempotent
  python -m rag.cli query "question" [--k 5] [--filter doc_type=pdf] [--filter topic=llm]
  python -m rag.cli stats
(run from the p1_rag/ directory)
"""
from __future__ import annotations

import argparse
import json

import yaml

from .config import get_settings
from .embedder import get_embedder
from .loaders import iter_corpus
from .store import LanceStore


def load_manifest(path: str) -> dict[str, dict]:
    try:
        return {d["id"]: d for d in yaml.safe_load(open(path))["documents"]}
    except FileNotFoundError:
        return {}


def parse_filters(items: list[str] | None) -> dict:
    out: dict[str, list[str]] = {}
    for it in items or []:
        key, _, val = it.partition("=")
        out.setdefault(key.strip(), []).append(val.strip())
    return {k: (v[0] if len(v) == 1 else v) for k, v in out.items()}


def main() -> None:
    ap = argparse.ArgumentParser(prog="rag")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p_ing = sub.add_parser("ingest")
    p_ing.add_argument("--corpus", default=None)
    p_ing.add_argument("--prune", action="store_true")
    p_q = sub.add_parser("query")
    p_q.add_argument("question")
    p_q.add_argument("--k", type=int, default=None)
    p_q.add_argument("--filter", action="append", help="field=value (doc_type, topic, doc_id)")
    sub.add_parser("stats")
    args = ap.parse_args()

    s = get_settings()
    if args.cmd == "ingest":
        emb = get_embedder(s.embed_model, s.query_instruction)
        store = LanceStore(s, emb)
        before = store.count()
        docs = iter_corpus(args.corpus or s.corpus_dir, load_manifest(s.manifest_path))
        rep = store.ingest(docs, prune=args.prune)
        rep["vectors_before"] = before
        print(json.dumps(rep, indent=2))
    elif args.cmd == "query":
        from .pipeline import RAGService
        svc = RAGService(s)
        res = svc.answer(args.question, k=args.k, filters=parse_filters(args.filter))
        show = {k: res[k] for k in ("answer", "citations", "refused", "refusal_reason", "n_chunks",
                                    "top_score", "latency_ms", "tokens")}
        print(json.dumps(show, indent=2))
    elif args.cmd == "stats":
        emb = get_embedder(s.embed_model, s.query_instruction)
        store = LanceStore(s, emb)
        df = store.all_rows(["doc_id", "doc_type", "topic", "n_tokens"])
        print(json.dumps({"vectors": store.count(), "distinct_chunk_ids": store.distinct_chunk_ids(),
                          "embed_model": s.embed_model, "dim": emb.dim, "chunk_cfg": s.chunk_cfg,
                          "docs": int(df["doc_id"].nunique()) if len(df) else 0,
                          "by_doc_type": df["doc_type"].value_counts().to_dict() if len(df) else {},
                          "mean_chunk_tokens": round(float(df["n_tokens"].mean()), 1) if len(df) else 0},
                         indent=2))


if __name__ == "__main__":
    main()
