"""LLM-as-judge command line (run from p2_judge/).

  # suite in -> structured verdicts + suite report out (pointwise, reference-based)
  python -m judge.cli run --suite suites/core_suite.yaml --gen-config v2 --out results/run_core_v2.json

  # judge a suite that already contains model_output (no generation)
  python -m judge.cli run --suite suites/validation_set.yaml --out results/run_validation.json

  # A/B: two generator configs, pairwise, both orders, winner declared
  python -m judge.cli ab --suite suites/core_suite.yaml --a v1 --b v2 --out results/ab_cli.json

  # audit: print the raw prompt and raw response of any logged judge call
  python -m judge.cli show-call <call_id>

Judge and generator are configured independently via env:
  GEN_MODEL / GEN_TEMPERATURE / GEN_MAX_TOKENS
  JUDGE_MODEL / JUDGE_TEMPERATURE / JUDGE_MAX_TOKENS / JUDGE_REASONING_EFFORT / JUDGE_JSON_MODE
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
from dataclasses import asdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from common.llm import DEFAULT_LOG, LEDGER, client_from_env  # noqa: E402

from .generator import generate  # noqa: E402
from .judge import Judge  # noqa: E402
from .rubric import CRITERIA  # noqa: E402
from .stats import sign_test_p  # noqa: E402
from .suite import load_suite  # noqa: E402


def _clients():
    gen = client_from_env("GEN", "generator", "qwen/qwen3.8-27b", max_tokens=1200)
    judge = client_from_env("JUDGE", "judge", "openai/gpt-oss-120b", max_tokens=1600, reasoning_effort="low")
    return gen, judge


def suite_report(verdicts) -> dict:
    ok = [v for v in verdicts if v.valid]
    rep = {"n_cases": len(verdicts), "valid_verdicts": len(ok), "invalid_verdicts": len(verdicts) - len(ok),
           "pass_rate": round(sum(v.passed for v in ok) / len(ok), 4) if ok else None,
           "mean_overall": round(statistics.mean(v.overall for v in ok), 4) if ok else None,
           "parse_status": {s: sum(v.parse_status == s for v in verdicts) for s in ("clean", "repaired", "reasked", "failed")}}
    if ok and ok[0].scores:
        rep["mean_by_criterion"] = {c: round(statistics.mean(v.scores[c] for v in ok), 3) for c in CRITERIA}
    return rep


def cmd_run(args) -> None:
    suite = load_suite(args.suite)
    gen, judge_client = _clients()
    cases = suite["cases"]
    missing = [c for c in cases if not c.get("model_output")]
    if missing:
        outs = generate(gen, missing, args.gen_config)
        for c in missing:
            c["model_output"] = outs[c["id"]]["output"]
    j = Judge(judge_client, args.judge_config)
    verdicts = [j.score(c, c["model_output"]) for c in cases]
    report = {"suite": suite["name"], "judge_model": judge_client.model, "judge_config": args.judge_config,
              "generator": (gen.model + f" ({args.gen_config})") if missing else "provided outputs",
              "report": suite_report(verdicts), "verdicts": [asdict(v) for v in verdicts],
              "usage": LEDGER.summary()}
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(report, indent=2, ensure_ascii=False))
    print(json.dumps(report["report"], indent=2))


def cmd_ab(args) -> None:
    suite = load_suite(args.suite)
    gen, judge_client = _clients()
    cases = suite["cases"]
    oa, ob = generate(gen, cases, args.a), generate(gen, cases, args.b)
    j = Judge(judge_client, "mitigated")
    pairs = [j.compare(c, oa[c["id"]]["output"], ob[c["id"]]["output"]) for c in cases]
    wins_b = sum(p["final"] == "y" for p in pairs)
    wins_a = sum(p["final"] == "x" for p in pairs)
    ties = sum(p["final"] == "tie" for p in pairs)
    two = [p for p in pairs if p["flip"] is not None]
    summ = {"a": args.a, "b": args.b, "wins_a": wins_a, "wins_b": wins_b, "ties": ties,
            "win_rate_b": round(wins_b / len(pairs), 4), "win_rate_a": round(wins_a / len(pairs), 4),
            "flip_rate": round(sum(p["flip"] for p in two) / len(two), 4) if two else None,
            "pass_rate_a": round(statistics.mean(float(p["passed_x"]) for p in pairs if "passed_x" in p), 4),
            "pass_rate_b": round(statistics.mean(float(p["passed_y"]) for p in pairs if "passed_y" in p), 4),
            "mean_overall_a": round(statistics.mean(p["overall_x"] for p in pairs if "overall_x" in p), 4),
            "mean_overall_b": round(statistics.mean(p["overall_y"] for p in pairs if "overall_y" in p), 4),
            "sign_test_p": round(sign_test_p(wins_b, wins_a), 4)}
    summ["winner"] = args.b if wins_b > wins_a else args.a if wins_a > wins_b else "tie"
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps({"summary": summ, "pairs": pairs, "usage": LEDGER.summary()}, indent=2,
                                         ensure_ascii=False))
    print(json.dumps(summ, indent=2))


def cmd_show_call(args) -> None:
    with open(DEFAULT_LOG, encoding="utf-8") as fh:
        for line in fh:
            rec = json.loads(line)
            if rec.get("call_id") == args.call_id:
                print("=== REQUEST (model=%s, role=%s) ===" % (rec["model"], rec["role"]))
                for m in rec["request"]["messages"]:
                    print(f"--- {m['role']} ---\n{m['content']}\n")
                print("=== RAW RESPONSE TEXT ===")
                print(rec["text"])
                print("\n=== USAGE ===", json.dumps(rec["usage"]))
                return
    sys.exit(f"call_id {args.call_id} not found in {DEFAULT_LOG}")


def main() -> None:
    ap = argparse.ArgumentParser(prog="judge")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--suite", required=True)
    r.add_argument("--gen-config", default="v2", choices=["v1", "v2"])
    r.add_argument("--judge-config", default="mitigated", choices=["mitigated", "baseline"])
    r.add_argument("--out", default="results/run.json")
    a = sub.add_parser("ab")
    a.add_argument("--suite", required=True)
    a.add_argument("--a", default="v1")
    a.add_argument("--b", default="v2")
    a.add_argument("--out", default="results/ab_cli.json")
    s = sub.add_parser("show-call")
    s.add_argument("call_id")
    args = ap.parse_args()
    {"run": cmd_run, "ab": cmd_ab, "show-call": cmd_show_call}[args.cmd](args)


if __name__ == "__main__":
    main()
