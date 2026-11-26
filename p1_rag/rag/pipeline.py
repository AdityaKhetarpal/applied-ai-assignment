"""Retrieve -> (no-context gate) -> grounded, cited answer. One RAGService per process.

"No relevant context" is handled in two layers so the model is never asked to answer
from nothing:
  1. RETRIEVAL GATE: if there are no hits, or the best cosine score < MIN_SCORE, we refuse
     without calling the LLM at all (cheap, and impossible to hallucinate).
  2. MODEL GATE: the prompt instructs the model to output exactly NO_ANSWER when the
     passages do not contain the answer; that string is detected and turned into a refusal.
Citations: passages are numbered [1]..[k]; the answer must cite them; citation numbers are
parsed, validated against what was actually retrieved, and returned with chunk/doc/page ids.
Every query is logged (JSON line) with per-stage latency, chunk count and token usage.
"""
from __future__ import annotations

import json
import logging
import re
import sys
import time
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))          # repo root -> `common`
from common.llm import LLMClient  # noqa: E402

from .config import Settings, get_settings  # noqa: E402
from .embedder import get_embedder  # noqa: E402
from .store import Hit, LanceStore  # noqa: E402

log = logging.getLogger("rag")
if not log.handlers:
    h = logging.StreamHandler()
    h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    log.addHandler(h)
    log.setLevel(logging.INFO)

REFUSAL = "I couldn't find the answer to that in the indexed documents."

SYSTEM_PROMPT = """You answer questions using ONLY the numbered passages provided.
Rules:
1. Every factual sentence must end with the citation(s) of the passage(s) that support it, e.g. [2] or [1][3].
2. Use only information stated in the passages. Do not add outside knowledge, guesses or assumptions.
3. If the passages do not contain the answer, reply with exactly: NO_ANSWER
4. Be concise: answer in 1-4 sentences."""


def format_context(hits: list[Hit]) -> str:
    blocks = []
    for i, h in enumerate(hits, start=1):
        where = f"{h.title}" + (f", p.{h.page}" if h.page else "")
        blocks.append(f"[{i}] (source: {where})\n{h.text.strip()}")
    return "\n\n".join(blocks)


def parse_citations(answer: str, n_passages: int) -> tuple[list[int], list[int]]:
    """Return (valid citation numbers in order of first use, invalid numbers)."""
    seen, valid, invalid = set(), [], []
    for m in re.finditer(r"\[(\d+(?:\s*,\s*\d+)*)\]", answer):
        for num in re.split(r"\s*,\s*", m.group(1)):
            n = int(num)
            if n in seen:
                continue
            seen.add(n)
            (valid if 1 <= n <= n_passages else invalid).append(n)
    return valid, invalid


class RAGService:
    def __init__(self, settings: Settings | None = None, table_name: str | None = None,
                 llm: LLMClient | None = None) -> None:
        self.s = settings or get_settings()
        self.embedder = get_embedder(self.s.embed_model, self.s.query_instruction)
        self.store = LanceStore(self.s, self.embedder, table_name=table_name)
        self.llm = llm or LLMClient(model=self.s.rag_model, role="rag_generator", temperature=0.0,
                                    max_tokens=self.s.rag_max_tokens)
        Path(self.s.query_log).parent.mkdir(parents=True, exist_ok=True)

    def retrieve(self, question: str, k: int | None = None, filters: dict | None = None):
        return self.store.search(question, k or self.s.top_k, filters)

    def answer(self, question: str, k: int | None = None, filters: dict | None = None,
               min_score: float | None = None, run_tag: str = "default") -> dict:
        qid = str(uuid.uuid4())[:8]
        k = k or self.s.top_k
        threshold = self.s.min_score if min_score is None else min_score
        t_start = time.perf_counter()
        hits, timings = self.retrieve(question, k, filters)
        top_score = hits[0].score if hits else None

        result = {"query_id": qid, "question": question, "k": k, "filters": filters or {},
                  "n_chunks": len(hits), "top_score": top_score, "min_score": threshold,
                  "retrieved": [h.as_dict() | {"text": h.text[:300]} for h in hits],
                  "refused": False, "refusal_reason": None, "answer": None, "citations": [],
                  "invalid_citations": [], "tokens": {"prompt": 0, "completion": 0, "total": 0},
                  "llm_model": self.llm.model}

        if not hits or top_score < threshold:
            result.update(refused=True, answer=REFUSAL,
                          refusal_reason="no_hits" if not hits else "below_threshold")
            timings["llm_ms"] = 0.0
        else:
            user = f"Passages:\n{format_context(hits)}\n\nQuestion: {question}"
            t0 = time.perf_counter()
            out = self.llm.chat([{"role": "system", "content": SYSTEM_PROMPT},
                                 {"role": "user", "content": user}],
                                run_tag=run_tag, meta={"query_id": qid, "component": "p1_answer"})
            # llm_ms = time of the successful API call (from the call log, also when replayed).
            # llm_wall_ms additionally includes client-side waits for free-tier rate limits.
            timings["llm_ms"] = out.latency_ms
            timings["llm_wall_ms"] = (time.perf_counter() - t0) * 1000
            text = out.text.strip()
            result["tokens"] = {"prompt": out.prompt_tokens, "completion": out.completion_tokens,
                                "total": out.prompt_tokens + out.completion_tokens}
            result["llm_cached"] = out.cached
            if text.upper().startswith("NO_ANSWER") or text.strip() == "NO_ANSWER":
                result.update(refused=True, answer=REFUSAL, refusal_reason="model_no_answer")
            else:
                valid, invalid = parse_citations(text, len(hits))
                result["answer"] = text
                result["invalid_citations"] = invalid
                result["citations"] = [
                    {"n": n, "chunk_id": hits[n - 1].chunk_id, "doc_id": hits[n - 1].doc_id,
                     "title": hits[n - 1].title, "page": hits[n - 1].page} for n in valid]
                result["uncited"] = not valid
        timings["wall_ms"] = (time.perf_counter() - t_start) * 1000
        # end-to-end service latency = embed + retrieve + LLM API time (rate-limit waits excluded)
        timings["total_ms"] = timings["embed_ms"] + timings["retrieve_ms"] + timings["llm_ms"]
        result["latency_ms"] = {k_: round(v, 2) for k_, v in timings.items()}
        self._log(result)
        return result

    def _log(self, r: dict) -> None:
        line = {"ts": time.time(), "query_id": r["query_id"], "question": r["question"][:200],
                "k": r["k"], "filters": r["filters"], "n_chunks": r["n_chunks"],
                "top_score": r["top_score"], "refused": r["refused"], "refusal_reason": r["refusal_reason"],
                "n_citations": len(r["citations"]), "latency_ms": r["latency_ms"], "tokens": r["tokens"]}
        log.info("query %s", json.dumps(line))
        with open(self.s.query_log, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(line) + "\n")
