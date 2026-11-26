"""Answer-quality evaluation: runs the full RAG pipeline on the fixed question set and
scores every answer with an LLM judge from a DIFFERENT model family than the generator.

  generator (RAG_MODEL)      : qwen/qwen3.8-27b        (Alibaba / Qwen family)
  judge     (P1_JUDGE_MODEL) : openai/gpt-oss-20b      (OpenAI family)

Per answer the judge returns structured JSON:
  claims_total / claims_supported -> faithfulness = supported / total (claims checked against
                                     the exact passages the generator saw)
  relevance (1-5)                 -> does it address the question asked
  correct (true/false)            -> agrees with the gold reference answer
Plus deterministic metrics: EM / F1 / gold-token recall vs gold answers, refusal accounting
(correct refusals on unanswerable, false refusals on answerable), citation validity,
end-to-end latency p50/p95 and token usage.

Run from p1_rag/:  python -m eval.run_answer_eval
"""
from __future__ import annotations

import json
import statistics
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from common.jsonparse import coerce_score, parse_json_object  # noqa: E402
from common.llm import LEDGER, client_from_env  # noqa: E402

from rag.cli import load_manifest  # noqa: E402
from rag.config import get_settings  # noqa: E402
from rag.loaders import iter_corpus  # noqa: E402
from rag.pipeline import RAGService, format_context  # noqa: E402
from rag.store import Hit  # noqa: E402

from .metrics import covers, exact_match, f1, gold_token_recall, locate, percentile  # noqa: E402

P1 = Path(__file__).resolve().parents[1]

JUDGE_SYSTEM = """You are a strict evaluator of a retrieval-augmented QA system.
You get: a QUESTION, the numbered PASSAGES the system retrieved, the system's ANSWER, and a GOLD reference answer.

Do this:
1. Split the ANSWER into atomic factual claims (ignore citation markers like [2]).
2. For each claim decide if it is directly supported by the PASSAGES (not by your own knowledge).
3. Rate RELEVANCE 1-5: 5 = directly and fully answers the question; 3 = partially answers or adds
   off-topic material; 1 = does not answer the question.
4. Decide CORRECT: true if the ANSWER states the same key fact(s) as the GOLD answer (wording may differ).

Return ONLY a JSON object:
{"claims_total": int, "claims_supported": int, "unsupported_claims": [string],
 "relevance": int, "correct": bool, "rationale": "one sentence"}"""


def judge_answer(judge, question: str, hits: list[dict], answer: str, gold: str, qid: str) -> dict:
    passages = format_context([Hit(**{k: h[k] for k in Hit.__dataclass_fields__}) for h in hits])
    user = (f"QUESTION: {question}\n\nPASSAGES:\n{passages}\n\nANSWER: {answer}\n\n"
            f"GOLD: {gold}")
    res = judge.chat([{"role": "system", "content": JUDGE_SYSTEM}, {"role": "user", "content": user}],
                     meta={"component": "p1_answer_judge", "qid": qid})
    obj, status = parse_json_object(res.text)
    out = {"judge_parse": status, "judge_call_id": res.call_id,
           "judge_tokens": res.prompt_tokens + res.completion_tokens}
    if obj is None:
        return out | {"faithfulness": None, "relevance": None, "correct": None}
    total = int(coerce_score(obj.get("claims_total"), 0, 100) or 0)
    supp = int(coerce_score(obj.get("claims_supported"), 0, 100) or 0)
    rel = coerce_score(obj.get("relevance"), 1, 5)
    return out | {"claims_total": total, "claims_supported": min(supp, total),
                  "faithfulness": (min(supp, total) / total) if total else 1.0,
                  "relevance": rel, "correct": bool(obj.get("correct")),
                  "unsupported_claims": obj.get("unsupported_claims", []),
                  "judge_rationale": obj.get("rationale", "")}


def main() -> None:
    s = get_settings()
    svc = RAGService(s)
    if svc.store.count() == 0:                                     # make the script self-contained
        print(svc.store.ingest(iter_corpus(s.corpus_dir, load_manifest(s.manifest_path))))
    judge = client_from_env("P1_JUDGE", role="p1_judge", default_model="openai/gpt-oss-20b",
                            max_tokens=1200, reasoning_effort="low")
    docs = {d.doc_id: d for d in iter_corpus(s.corpus_dir, load_manifest(s.manifest_path))}
    questions = yaml.safe_load((P1 / "eval" / "questions.yaml").read_text())["questions"]

    rows = []
    for q in questions:
        r = svc.answer(q["question"], k=s.top_k)
        answerable = bool(q["evidence"])
        ev = [(e["doc_id"], *locate(docs[e["doc_id"]].text, e["quote"])) for e in q["evidence"]]
        retrieved = [(h["doc_id"], h["char_start"], h["char_end"]) for h in r["retrieved"]]
        hit = any(covers(c, e) for c in retrieved for e in ev) if answerable else None
        row = {"id": q["id"], "answerable": answerable, "question": q["question"], "gold": q["gold_answer"],
               "answer": r["answer"], "refused": r["refused"], "refusal_reason": r["refusal_reason"],
               "retrieval_hit@k": hit, "top_score": r["top_score"], "n_citations": len(r["citations"]),
               "invalid_citations": r["invalid_citations"], "latency_ms": r["latency_ms"], "tokens": r["tokens"]}
        if answerable and not r["refused"]:
            # judge sees the full text of the passages the generator saw
            full_hits = svc.store.search(q["question"], s.top_k)[0]
            row |= judge_answer(judge, q["question"], [h.as_dict() for h in full_hits], r["answer"],
                                q["gold_answer"], q["id"])
            row["em"] = exact_match(r["answer"], q["gold_answer"])
            row["f1"] = f1(r["answer"], q["gold_answer"])
            row["gold_token_recall"] = gold_token_recall(r["answer"], q["gold_answer"])
        elif answerable:                                           # false refusal
            row |= {"relevance": 1.0, "correct": False, "em": 0.0, "f1": 0.0, "gold_token_recall": 0.0}
        rows.append(row)
        print(f"{q['id']} refused={r['refused']} hit={hit} correct={row.get('correct')} "
              f"faith={row.get('faithfulness')} {r['latency_ms']['total_ms']:.0f}ms")

    ans = [r for r in rows if r["answerable"]]
    answered = [r for r in ans if not r["refused"]]
    unans = [r for r in rows if not r["answerable"]]
    judged = [r for r in answered if r.get("faithfulness") is not None]
    mean = lambda xs: round(statistics.mean(xs), 4) if xs else None  # noqa: E731
    e2e = [r["latency_ms"]["total_ms"] for r in rows]
    gen = [r["latency_ms"]["llm_ms"] for r in rows if r["latency_ms"].get("llm_ms")]
    hit_ok = [r for r in ans if r["retrieval_hit@k"]]
    hit_miss = [r for r in ans if not r["retrieval_hit@k"]]
    summary = {
        "generator": svc.llm.model, "judge": judge.model, "k": s.top_k,
        "chunking": f"{s.chunk_size}/{s.chunk_overlap}", "min_score": s.min_score,
        "n_questions": len(rows), "n_answerable": len(ans), "n_unanswerable": len(unans),
        "answered_answerable": len(answered),
        "false_refusal_rate": round(1 - len(answered) / len(ans), 4),
        "unanswerable_correctly_refused": f"{sum(r['refused'] for r in unans)}/{len(unans)}",
        "unanswerable_refusal_reasons": [r["refusal_reason"] for r in unans],
        "faithfulness_mean": mean([r["faithfulness"] for r in judged]),
        "fully_faithful_share": mean([float(r["faithfulness"] == 1.0) for r in judged]),
        "relevance_mean_1to5": mean([r["relevance"] for r in ans if r.get("relevance") is not None]),
        "correct_rate_answerable": mean([float(bool(r.get("correct"))) for r in ans]),
        "em": mean([r["em"] for r in ans]), "f1": mean([r["f1"] for r in ans]),
        "gold_token_recall": mean([r["gold_token_recall"] for r in ans]),
        "answers_with_valid_citation": mean([float(r["n_citations"] > 0) for r in answered]),
        "answers_with_invalid_citation": sum(bool(r["invalid_citations"]) for r in answered),
        "judge_parse_status": {s_: sum(r.get("judge_parse") == s_ for r in judged) for s_ in ("clean", "repaired", "failed")},
        "weak_link": {
            "retrieval_hit_rate@k": mean([float(bool(r["retrieval_hit@k"])) for r in ans]),
            "correct_when_retrieval_hit": f"{sum(bool(r.get('correct')) for r in hit_ok)}/{len(hit_ok)}",
            "correct_when_retrieval_miss": f"{sum(bool(r.get('correct')) for r in hit_miss)}/{len(hit_miss)}",
        },
        "latency_ms": {"e2e_p50": round(percentile(e2e, .5), 1), "e2e_p95": round(percentile(e2e, .95), 1),
                       "llm_p50": round(percentile(gen, .5), 1), "llm_p95": round(percentile(gen, .95), 1)},
        "tokens": {"generator_total": sum(r["tokens"]["total"] for r in rows),
                   "generator_mean_per_answered": mean([r["tokens"]["total"] for r in rows if r["tokens"]["total"]]),
                   "judge_total": sum(r.get("judge_tokens", 0) for r in rows)},
        "llm_usage": LEDGER.summary(),
    }
    out = {"summary": summary, "per_question": rows}
    (P1 / "results").mkdir(exist_ok=True)
    (P1 / "results" / "answer_metrics.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
