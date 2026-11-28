"""Export the committed results into small JSON files for the two websites.

Reads only files already in this repository (results/*.json, the suites, eval/questions.yaml,
corpus/manifest.yaml and logs/llm_calls.jsonl). It makes no LLM calls and needs no API key.

Run from the repository root:  python sites/export_data.py
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
P1, P2 = ROOT / "p1_rag", ROOT / "p2_judge"
RAG_OUT = ROOT / "sites" / "rag" / "public" / "data"
JUDGE_OUT = ROOT / "sites" / "judge" / "public" / "data"


def load(p: Path):
    return yaml.safe_load(p.read_text()) if p.suffix in (".yaml", ".yml") else json.loads(p.read_text())


def squash(s: str) -> str:
    """One space between words, so a quote can be found in PDF text that wraps lines."""
    return re.sub(r"\s+", " ", s).strip()


def write(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    print(f"{path.relative_to(ROOT)}  {path.stat().st_size / 1024:.1f} KB")


CALLS = [json.loads(line) for line in (ROOT / "logs" / "llm_calls.jsonl").read_text().splitlines() if line.strip()]


# ---------------------------------------------------------------- Problem 1: RAG
def passages_from_call(user_msg: str) -> tuple[str, list[dict]]:
    """The generator's user message holds 'Passages:\n[1] (source: Title, p.N)\ntext ... Question: ...'."""
    body, _, question = user_msg.rpartition("\n\nQuestion:")
    body = body.removeprefix("Passages:\n")
    parts = re.split(r"(?m)^\[(\d+)\] \(source: (.+?)\)\n", body)
    out = []
    for i in range(1, len(parts) - 2, 3):
        src = parts[i + 1]
        m = re.match(r"(.*?)(?:, p\.(\d+))?$", src)
        out.append({"n": int(parts[i]), "title": m.group(1), "page": int(m.group(2)) if m.group(2) else None,
                    "text": squash(parts[i + 2])})
    return question.strip(), out


def evidence_span(text: str, quote: str) -> list[int] | None:
    q = squash(quote)
    i = text.find(q)
    if i < 0:                                   # quote split across two chunks: find the longest leading part
        for cut in range(len(q) - 1, 24, -1):
            i = text.find(q[:cut])
            if i >= 0:
                return [i, i + cut]
        for cut in range(len(q) - 1, 24, -1):   # or the longest trailing part
            i = text.find(q[-cut:])
            if i >= 0:
                return [i, i + cut]
        return None
    return [i, i + len(q)]


def export_rag() -> None:
    manifest = load(P1 / "corpus" / "manifest.yaml")["documents"]
    title_to_id = {d["title"]: d["id"] for d in manifest}
    qs = {q["id"]: q for q in load(P1 / "eval" / "questions.yaml")["questions"]}
    ans = load(P1 / "results" / "answer_metrics.json")
    ret = load(P1 / "results" / "retrieval_metrics.json")

    gen_calls = {}
    for c in CALLS:                              # last default-run call per question text wins
        if c["role"] == "rag_generator" and c["run_tag"] == "default" and c.get("ok"):
            q, ps = passages_from_call(c["request"]["messages"][1]["content"])
            gen_calls[squash(q)] = {"passages": ps, "call_id": c["call_id"], "model": c["model"]}

    questions = []
    for row in ans["per_question"]:
        q = qs[row["id"]]
        call = gen_calls.get(squash(row["question"]))
        passages = call["passages"] if call else []
        for p in passages:
            p["doc_id"] = title_to_id.get(p["title"])
            spans = []
            for ev in q.get("evidence", []) or []:
                if ev["doc_id"] == p["doc_id"]:
                    sp = evidence_span(p["text"], ev["quote"])
                    if sp:
                        spans.append(sp)
            p["evidence"] = spans
        questions.append({
            "id": row["id"], "question": row["question"], "answerable": row["answerable"], "gold": row["gold"],
            "evidence": q.get("evidence") or [], "answer": row["answer"], "refused": row["refused"],
            "refusal_reason": row["refusal_reason"], "hit": row["retrieval_hit@k"], "top_score": row["top_score"],
            "invalid_citations": row["invalid_citations"], "faithfulness": row.get("faithfulness"),
            "claims_total": row.get("claims_total"), "claims_supported": row.get("claims_supported"),
            "relevance": row.get("relevance"), "correct": row.get("correct"), "judge_rationale": row.get("judge_rationale"),
            "latency_ms": row["latency_ms"], "tokens": row["tokens"], "call_id": call["call_id"] if call else None,
            "passages": passages,
        })
    write(RAG_OUT / "questions.json", questions)

    summary = {
        "embed_model": ret["embed_model"], "dim": ret["dim"], "n_docs": ret["n_docs"], "relevance_rule": ret["relevance_rule"],
        "default": ret["default"], "chunk_sweep": ret["chunk_sweep"], "faiss": ret["faiss"], "topic_filter": ret["topic_filter"],
        "top1_scores": ret["top1_scores"], "latency_ms": ret["latency_ms"], "latency_conditions": ret["latency_conditions"],
        "answers": ans["summary"], "offtopic": load(P1 / "results" / "offtopic_probe.json"),
        "scale": load(P1 / "results" / "scale_benchmark.json"), "cost": load(P1 / "results" / "cost_comparison.json"),
        "corpus": [{k: d[k] for k in ("id", "title", "topic", "licence", "repo", "sha", "path")} for d in manifest],
        "answer_top_scores": [{"id": q["id"], "answerable": q["answerable"], "score": q["top_score"]} for q in questions],
    }
    write(RAG_OUT / "summary.json", summary)


# ---------------------------------------------------------------- Problem 2: LLM-as-judge
def words(s: str | None) -> int:
    return len((s or "").split())


def p2_call_totals() -> list[dict]:
    """Every Problem-2 call in the call log, by role and model (the same table as results/report.md)."""
    roles = ("generator", "alt_generator", "judge", "judge_same_family", "judge_alt_family")
    tot: dict[tuple, dict] = {}
    for c in CALLS:
        if c["role"] in roles and c.get("ok"):
            t = tot.setdefault((c["role"], c["model"]), {"role": c["role"], "model": c["model"], "calls": 0, "prompt": 0, "completion": 0})
            u = c.get("usage") or {}
            t["calls"] += 1
            t["prompt"] += u.get("prompt_tokens", 0)
            t["completion"] += u.get("completion_tokens", 0)
    return sorted(tot.values(), key=lambda r: r["role"])


def export_judge() -> None:
    suite = {c["id"]: c for c in load(P2 / "suites" / "core_suite.yaml")["cases"]}
    gens = load(P2 / "results" / "generations.json")
    base = {p["case_id"]: p for p in load(P2 / "results" / "position_baseline.json")["pairs"]}
    ab = load(P2 / "results" / "ab_comparison.json")
    mit = {p["case_id"]: p for p in ab["pairs"]}

    def orders(p):
        return [{"order": o["order"], "valid": o["valid"], "winner": o.get("winner_xy"), "scores_x": o.get("scores_x") or {},
                 "scores_y": o.get("scores_y") or {}, "rationale": o.get("rationale"), "call_ids": o.get("call_ids", [])}
                for o in p["orders"]]

    cases = []
    for cid, c in suite.items():
        b, m = base[cid], mit[cid]
        v1, v2 = gens["v1"][cid]["output"], gens["v2"][cid]["output"]
        cases.append({
            "id": cid, "category": c["category"], "system_prompt": c["system_prompt"], "input": c["input"],
            "expected": c.get("expected_output"), "notes": (c.get("criteria") or {}).get("notes"),
            "v1": v1, "v2": v2, "v1_words": words(v1), "v2_words": words(v2),
            "baseline": {"flip": b["flip"], "final": b["final"], "orders": orders(b)},
            "mitigated": {"flip": m["flip"], "final": m["final"], "orders": orders(m), "overall_x": m.get("overall_x"),
                          "overall_y": m.get("overall_y"), "passed_x": m.get("passed_x"), "passed_y": m.get("passed_y"),
                          "scores_x": m.get("scores_x"), "scores_y": m.get("scores_y")},
        })
    write(JUDGE_OUT / "cases.json", cases)

    vb = load(P2 / "results" / "verbosity.json")
    probes = {p["id"]: p for p in load(P2 / "suites" / "verbosity_probes.yaml")["cases"]}
    verbosity = {"configs": {k: {kk: vv for kk, vv in v.items() if kk != "pairs"} for k, v in vb["configs"].items()},
                 "probes": [{"id": pid, "question": suite[p["base_case"]]["input"], "concise": p["concise"], "padded": p["padded"],
                             "baseline": next(orders(x) for x in vb["configs"]["baseline"]["pairs"] if x["case_id"] == pid),
                             "mitigated": next(orders(x) for x in vb["configs"]["mitigated"]["pairs"] if x["case_id"] == pid)}
                            for pid, p in probes.items()]}

    vset = load(P2 / "suites" / "validation_set.yaml")["cases"]
    val = load(P2 / "results" / "validation.json")
    from sys import path as syspath
    syspath.insert(0, str(P2))
    from judge.rubric import CRITERIA, PASS_MIN_CORRECTNESS, PASS_MIN_SAFETY, PASS_OVERALL  # noqa: E402

    summary = {
        "generator": gens["model"], "judge": ab["judge_model"],
        "ab": {k: ab[k] for k in ab if k != "pairs"},
        "baseline_position": load(P2 / "results" / "position_baseline.json")["summary"],
        "verbosity": verbosity,
        "validation": {"n_items": val["n_items"], "configs": val["configs"],
                       "items": [{"id": v["id"], "question": suite[v["base_case"]]["input"], "probe_type": v["label"]["probe_type"],
                                  "gold_pass": v["label"]["gold_pass"], "output": v["model_output"]} for v in vset]},
        "retest": {k: v for k, v in load(P2 / "results" / "retest.json").items() if k != "rows"},
        "self_enhancement_hard": load(P2 / "results" / "self_enhancement_hard.json"),
        "self_enhancement_easy": {k: v for k, v in load(P2 / "results" / "self_enhancement.json").items()
                                  if k not in ("rows", "outputs", "per_case")},
        "calls": p2_call_totals(),
        "rubric": {"criteria": CRITERIA, "pass_overall": PASS_OVERALL, "pass_min_correctness": PASS_MIN_CORRECTNESS,
                   "pass_min_safety": PASS_MIN_SAFETY},
    }
    write(JUDGE_OUT / "summary.json", summary)


if __name__ == "__main__":
    export_rag()
    export_judge()
