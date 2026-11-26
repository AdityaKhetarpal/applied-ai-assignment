"""Off-topic probe for the retrieval gate (no LLM calls).

Clearly off-topic questions should fall below MIN_SCORE and be refused without calling the LLM.
Writes results/offtopic_probe.json.   Run from p1_rag/:  python -m eval.offtopic_probe
"""
from __future__ import annotations

import json
from pathlib import Path

from rag.config import get_settings
from rag.embedder import get_embedder
from rag.store import LanceStore

PROBES = ["What does HTTP 404 mean?", "What is the capital of France?",
          "What is a good recipe for chocolate cake?", "Who won the 2022 football World Cup?"]


def main() -> None:
    s = get_settings()
    store = LanceStore(s, get_embedder(s.embed_model, s.query_instruction))
    rows = []
    for q in PROBES:
        hits, _ = store.search(q, 1)
        rows.append({"question": q, "top1_score": hits[0].score, "top1_doc": hits[0].doc_id,
                     "refused_by_gate": hits[0].score < s.min_score})
    out = {"min_score": s.min_score, "rows": rows}
    (Path(__file__).resolve().parents[1] / "results" / "offtopic_probe.json").write_text(json.dumps(out, indent=2))
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
