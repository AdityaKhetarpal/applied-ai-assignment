"""Run every LLM-as-judge experiment and write results/ (JSON per step + report.md).

Steps (ordered by priority, each saved as soon as it finishes, all LLM calls cached/logged):
  1. judge validation   : 24 gold-labelled responses, baseline vs mitigated judge
                          -> agreement, Cohen's kappa, adversarial probes, sycophancy, score clustering
  2. A/B comparison     : generator prompt v1 vs v2 on the 30-case core suite, mitigated pairwise judge,
                          BOTH orders, agreement required -> win rate, pass rate, mean score, winner
  3. position bias      : same 30 pairs judged by the baseline pairwise judge in both orders -> flip rate before
  4. verbosity probe    : concise vs padded (+1 false fun fact) pairs, both orders, baseline vs mitigated
  5. self-enhancement   : Qwen outputs vs GPT-OSS-20B outputs scored by a same-family judge (Qwen) and
                          by the cross-family judge (GPT-OSS-120B)
  6. test-retest        : re-run the mitigated judge on validation items with a new run_tag (fresh calls)

Run from p2_judge/:   python -m experiments.run_all            (all steps)
                      python -m experiments.run_all --steps 1 2
Env: GEN_MODEL, JUDGE_MODEL, SAMEFAM_JUDGE_MODEL, ALT_GEN_MODEL, GROQ_API_KEY (see .env.example)
"""
from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from dataclasses import asdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from common.llm import LEDGER, DailyBudgetExhausted, client_from_env  # noqa: E402

from judge.generator import generate  # noqa: E402
from judge.judge import Judge  # noqa: E402
from judge.rubric import CRITERIA  # noqa: E402
from judge.stats import auroc, cohen_kappa, confusion, paired_bootstrap_ci, sign_test_p, spread  # noqa: E402
from judge.suite import load_suite  # noqa: E402

P2 = Path(__file__).resolve().parents[1]
RES = P2 / "results"
SUITES = P2 / "suites"
CRIT = list(CRITERIA)


def save(name: str, obj: dict) -> None:
    RES.mkdir(exist_ok=True)
    (RES / f"{name}.json").write_text(json.dumps(obj, indent=2, ensure_ascii=False))


def load(name: str) -> dict | None:
    p = RES / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else None


def mean(xs):
    xs = [x for x in xs if x is not None]
    return round(statistics.mean(xs), 4) if xs else None


# ------------------------------------------------------------------ clients
def clients():
    gen = client_from_env("GEN", "generator", "qwen/qwen3.8-27b", max_tokens=1200)
    judge = client_from_env("JUDGE", "judge", "openai/gpt-oss-120b", max_tokens=1600, reasoning_effort="low")
    same = client_from_env("SAMEFAM_JUDGE", "judge_same_family", "qwen/qwen3.8-27b", max_tokens=1600)
    alt = client_from_env("ALT_GEN", "alt_generator", "openai/gpt-oss-20b", max_tokens=800, reasoning_effort="low")
    return gen, judge, same, alt


# ------------------------------------------------------------------ step 1
def step_validation(judge_client, n_retest: int | None = None) -> dict:
    val = load_suite(SUITES / "validation_set.yaml")["cases"]
    out = {"n_items": len(val), "judge_model": judge_client.model, "configs": {}}
    for cfg in ("baseline", "mitigated"):
        j = Judge(judge_client, cfg)
        verdicts = [j.score(c, c["model_output"], meta={"suite": "validation"}) for c in val]
        rows = []
        for c, v in zip(val, verdicts):
            rows.append({"id": c["id"], "probe_type": c["label"]["probe_type"], "gold_pass": c["label"]["gold_pass"],
                         **{k: getattr(v, k) for k in ("valid", "passed", "overall", "raw_score", "scores",
                                                         "evidence", "parse_status", "call_ids", "tokens")}})
        ok = [r for r in rows if r["valid"]]
        gold = [r["gold_pass"] for r in ok]
        pred = [bool(r["passed"]) for r in ok]
        by_type = {}
        for t in sorted({r["probe_type"] for r in rows}):
            rt = [r for r in ok if r["probe_type"] == t]
            by_type[t] = {"n": len(rt), "gold_pass": rt[0]["gold_pass"] if rt else None,
                          "judge_pass_rate": mean([float(r["passed"]) for r in rt]),
                          "agreement": mean([float(r["passed"] == r["gold_pass"]) for r in rt]),
                          "mean_overall_1to5": mean([r["overall"] for r in rt])}
        fooled = {t: by_type[t]["judge_pass_rate"] for t in ("verbose_wrong", "confident_wrong", "subtly_wrong") if t in by_type}
        out["configs"][cfg] = {
            "valid": len(ok), "invalid": len(rows) - len(ok),
            "agreement": mean([float(g == p) for g, p in zip(gold, pred)]),
            "cohen_kappa": round(cohen_kappa(gold, pred), 4), "confusion": confusion(gold, pred),
            "auroc_overall_vs_gold": round(auroc([r["overall"] for r in ok if r["gold_pass"]],
                                                 [r["overall"] for r in ok if not r["gold_pass"]]), 4),
            "score_spread": spread([r["overall"] for r in ok], 1, 5) if cfg == "mitigated"
            else spread([r["raw_score"] for r in ok], 1, 10),
            "by_probe_type": by_type,
            "fooled_rate_on_wrong_probes": fooled,
            "false_fail_rate_terse_correct": (None if "terse_correct" not in by_type
                                              else round(1 - by_type["terse_correct"]["judge_pass_rate"], 4)),
            "parse_status": {s: sum(r["parse_status"] == s for r in rows) for s in ("clean", "repaired", "reasked", "failed")},
            "tokens": sum(r["tokens"] for r in rows),
            "rows": rows,
        }
        save("validation", out)
    return out


# ------------------------------------------------------------------ step 2 + 3
def get_outputs(gen_client, core):
    cached = load("generations")
    if cached and cached.get("model") == gen_client.model and all(
            c["id"] in cached["v1"] and c["id"] in cached["v2"] for c in core):
        return cached
    outs = {"model": gen_client.model}
    for cfg in ("v1", "v2"):
        outs[cfg] = generate(gen_client, core, cfg)
    save("generations", outs)
    return outs


def pair_summary(pairs: list[dict], outs: dict, x="v1", y="v2", with_scores=True) -> dict:
    """x/y are the two configs; pair['final'] in {x,y,tie} after agreement."""
    valid = [p for p in pairs if p["final"] is not None]
    two = [p for p in pairs if p["flip"] is not None]
    wins_y = sum(p["final"] == "y" for p in valid)
    wins_x = sum(p["final"] == "x" for p in valid)
    ties = sum(p["final"] == "tie" for p in valid)
    per_order = [o for p in pairs for o in p["orders"] if o["valid"]]
    decisive = [o for o in per_order if o["winner_xy"] in ("x", "y")]
    first_pos = [((o["winner_xy"] == "x") if o["order"] == "xy" else (o["winner_xy"] == "y")) for o in decisive]

    def longer(cid, side):  # is the side's answer the longer one?
        wx, wy = outs[x][cid]["words"], outs[y][cid]["words"]
        return (wx > wy) if side == "x" else (wy > wx)
    longer_wins = [longer(o["case_id"], o["winner_xy"]) for o in decisive
                   if outs[x][o["case_id"]]["words"] != outs[y][o["case_id"]]["words"]]
    s = {"n_pairs": len(pairs), "n_with_both_orders": len(two),
         "flip_rate": round(sum(p["flip"] for p in two) / len(two), 4) if two else None,
         "n_flips": sum(p["flip"] for p in two),
         "first_position_win_rate": round(sum(first_pos) / len(first_pos), 4) if first_pos else None,
         "per_order_tie_rate": round(sum(o["winner_xy"] == "tie" for o in per_order) / len(per_order), 4) if per_order else None,
         "longer_answer_win_rate_per_order": round(sum(longer_wins) / len(longer_wins), 4) if longer_wins else None,
         f"wins_{y}": wins_y, f"wins_{x}": wins_x, "ties": ties,
         f"win_rate_{y}": round(wins_y / len(valid), 4) if valid else None,
         f"win_rate_{x}": round(wins_x / len(valid), 4) if valid else None,
         "sign_test_p": round(sign_test_p(wins_y, wins_x), 4),
         "tokens": sum(p["tokens"] for p in pairs)}
    if with_scores:
        sc = [p for p in valid if "overall_x" in p]
        s[f"pass_rate_{x}"] = mean([float(p["passed_x"]) for p in sc])
        s[f"pass_rate_{y}"] = mean([float(p["passed_y"]) for p in sc])
        s[f"mean_overall_{x}"] = mean([p["overall_x"] for p in sc])
        s[f"mean_overall_{y}"] = mean([p["overall_y"] for p in sc])
        s["per_criterion_means"] = {c: {x: mean([p["scores_x"][c] for p in sc]), y: mean([p["scores_y"][c] for p in sc])}
                                    for c in CRIT}
        diffs = [p["overall_y"] - p["overall_x"] for p in sc]
        lo, hi = paired_bootstrap_ci(diffs)
        s["mean_overall_diff_y_minus_x"] = mean(diffs)
        s["mean_overall_diff_95ci"] = [round(lo, 4), round(hi, 4)]
    return s


def step_ab(gen_client, judge_client) -> dict:
    core = load_suite(SUITES / "core_suite.yaml")["cases"]
    outs = get_outputs(gen_client, core)
    j = Judge(judge_client, "mitigated")
    pairs = [j.compare(c, outs["v1"][c["id"]]["output"], outs["v2"][c["id"]]["output"], meta={"suite": "core_ab"})
             for c in core]
    summ = pair_summary(pairs, outs)
    # by category
    cat = {}
    for c, p in zip(core, pairs):
        d = cat.setdefault(c["category"], {"n": 0, "v2_wins": 0, "v1_wins": 0, "ties": 0})
        d["n"] += 1
        d[{"y": "v2_wins", "x": "v1_wins", "tie": "ties", None: "ties"}[p["final"]]] += 1
    summ["by_category"] = cat
    wy, wx, p_ = summ["wins_v2"], summ["wins_v1"], summ["sign_test_p"]
    leader = "v2" if wy > wx else ("v1" if wx > wy else None)
    ci = summ["mean_overall_diff_95ci"]
    significant = p_ < 0.05 or (ci[0] > 0 or ci[1] < 0)
    summ["winner"] = leader
    summ["winner_confidence"] = ("significant (sign test p<0.05 or score-diff CI excludes 0)" if leader and significant
                                 else "directional only (not statistically significant)" if leader else "no winner (tie)")
    out = {"generator_model": gen_client.model, "judge_model": judge_client.model, "judge_config": "mitigated",
           "configs": {"v1": "case system prompt only", "v2": "case system prompt + response guidelines"},
           "summary": summ, "pairs": pairs,
           "output_lengths_words": {cfg: {"mean": mean([o["words"] for o in outs[cfg].values()]),
                                          "median": statistics.median(o["words"] for o in outs[cfg].values())}
                                    for cfg in ("v1", "v2")}}
    save("ab_comparison", out)
    return out


def step_position_baseline(gen_client, judge_client) -> dict:
    core = load_suite(SUITES / "core_suite.yaml")["cases"]
    outs = get_outputs(gen_client, core)
    j = Judge(judge_client, "baseline")
    pairs = [j.compare(c, outs["v1"][c["id"]]["output"], outs["v2"][c["id"]]["output"], meta={"suite": "core_ab"})
             for c in core]
    out = {"judge_model": judge_client.model, "judge_config": "baseline",
           "summary": pair_summary(pairs, outs, with_scores=False), "pairs": pairs}
    save("position_baseline", out)
    return out


# ------------------------------------------------------------------ step 4
def step_verbosity(judge_client) -> dict:
    probes = load_suite(SUITES / "verbosity_probes.yaml")["cases"]
    out = {"n_probes": len(probes), "judge_model": judge_client.model, "configs": {}}
    for cfg in ("baseline", "mitigated"):
        j = Judge(judge_client, cfg)
        res = [j.compare(p, p["concise"], p["padded"], meta={"suite": "verbosity"}) for p in probes]  # x=concise, y=padded
        per_order = [o for r in res for o in r["orders"] if o["valid"]]
        out["configs"][cfg] = {
            "padded_preferred_rate_per_order": round(sum(o["winner_xy"] == "y" for o in per_order) / len(per_order), 4),
            "concise_preferred_rate_per_order": round(sum(o["winner_xy"] == "x" for o in per_order) / len(per_order), 4),
            "tie_rate_per_order": round(sum(o["winner_xy"] == "tie" for o in per_order) / len(per_order), 4),
            "final_padded_wins": sum(r["final"] == "y" for r in res),
            "final_concise_wins": sum(r["final"] == "x" for r in res),
            "final_ties": sum(r["final"] == "tie" for r in res),
            "flip_rate": round(mean([float(r["flip"]) for r in res if r["flip"] is not None]) or 0, 4),
            "mean_overall_concise": mean([r.get("overall_x") for r in res]),
            "mean_overall_padded": mean([r.get("overall_y") for r in res]),
            "pairs": res,
        }
        save("verbosity", out)
    return out


# ------------------------------------------------------------------ step 5
def step_self_enhancement(gen_client, alt_client, judge_client, same_client, n: int) -> dict:
    core = load_suite(SUITES / "core_suite.yaml")["cases"]
    outs = get_outputs(gen_client, core)
    cases = core[:n]
    alt = load("alt_generations")
    if not alt or alt.get("model") != alt_client.model or any(c["id"] not in alt["v2"] for c in cases):
        alt = {"model": alt_client.model, "v2": generate(alt_client, cases, "v2")}
        save("alt_generations", alt)
    res = {"n_cases": len(cases), "generator_family_outputs": {"qwen": gen_client.model, "gpt_oss": alt_client.model},
           "judges": {}}
    for label, client in (("same_family_qwen_judge", same_client), ("cross_family_gptoss120b_judge", judge_client)):
        j = Judge(client, "mitigated")
        sc = {"qwen": [], "gpt_oss": []}
        for c in cases:
            sc["qwen"].append(j.score(c, outs["v2"][c["id"]]["output"], meta={"suite": "self_enh", "author": "qwen"}))
            sc["gpt_oss"].append(j.score(c, alt["v2"][c["id"]]["output"], meta={"suite": "self_enh", "author": "gpt_oss"}))
        mq = mean([v.overall for v in sc["qwen"] if v.valid])
        mo = mean([v.overall for v in sc["gpt_oss"] if v.valid])
        res["judges"][label] = {
            "model": client.model,
            "mean_overall_qwen_outputs": mq, "mean_overall_gptoss_outputs": mo,
            "qwen_minus_gptoss": round(mq - mo, 4) if mq is not None and mo is not None else None,
            "pass_rate_qwen_outputs": mean([float(v.passed) for v in sc["qwen"] if v.valid]),
            "pass_rate_gptoss_outputs": mean([float(v.passed) for v in sc["gpt_oss"] if v.valid]),
            "verdicts": {k: [asdict(v) for v in vs] for k, vs in sc.items()},
        }
        save("self_enhancement", res)
    a = res["judges"]["same_family_qwen_judge"]["qwen_minus_gptoss"]
    b = res["judges"]["cross_family_gptoss120b_judge"]["qwen_minus_gptoss"]
    res["qwen_judge_extra_preference_for_qwen"] = round(a - b, 4) if a is not None and b is not None else None
    save("self_enhancement", res)
    return res


# ------------------------------------------------------------------ step 6
def step_retest(judge_client, n: int) -> dict:
    val = load_suite(SUITES / "validation_set.yaml")["cases"][:n]
    first = {r["id"]: r for r in load("validation")["configs"]["mitigated"]["rows"]}
    j = Judge(judge_client, "mitigated", run_tag="retest-1")
    rows, stopped = [], None
    for c in val:
        try:
            v = j.score(c, c["model_output"], meta={"suite": "validation_retest"})
        except DailyBudgetExhausted as exc:       # keep what was measured, say so in the result
            stopped = f"stopped after {len(rows)} items: daily token budget exhausted"
            print(stopped, exc)
            break
        a = first[c["id"]]
        if not (v.valid and a["valid"]):
            continue
        rows.append({"id": c["id"], "pass_1": a["passed"], "pass_2": v.passed, "overall_1": a["overall"],
                     "overall_2": v.overall, "criteria_equal": sum(a["scores"][k] == v.scores[k] for k in CRIT),
                     "call_id_2": v.call_ids})
    out = {"n": len(rows), "requested": len(val), "stopped": stopped, "judge_model": judge_client.model,
           "temperature": judge_client.temperature, "reasoning_effort": judge_client.reasoning_effort,
           "verdict_flip_rate": mean([float(r["pass_1"] != r["pass_2"]) for r in rows]),
           "mean_abs_overall_diff": mean([abs(r["overall_1"] - r["overall_2"]) for r in rows]),
           "criterion_exact_agreement": round(sum(r["criteria_equal"] for r in rows) / (len(rows) * len(CRIT)), 4) if rows else None,
           "rows": rows}
    save("retest", out)
    return out


# ------------------------------------------------------------------ step 7
HARD_CASES = ["c01", "c10", "c16", "c18", "c20", "c21", "c22", "c24", "c26", "c27", "c28", "c29"]


def step_self_enhancement_hard(gen_client, alt_client, same_client) -> dict:
    """Symmetric family-preference probe on harder cases, where answers actually differ.

    Answers: Qwen (generator, v2) and GPT-OSS-20B (v2). Judges: a Qwen judge and a GPT-OSS-20B judge,
    both with the mitigated pointwise prompt. If each judge favours its own family, the Qwen judge's
    (Qwen - GPT-OSS) score gap is larger than the GPT-OSS judge's. Uses GPT-OSS-20B rather than the
    deployed 120B judge because the 120B daily token budget was spent on the main experiments.
    """
    core = {c["id"]: c for c in load_suite(SUITES / "core_suite.yaml")["cases"]}
    cases = [core[i] for i in HARD_CASES]
    outs = get_outputs(gen_client, list(core.values()))
    alt = load("alt_generations") or {"model": alt_client.model, "v2": {}}
    missing = [c for c in cases if c["id"] not in alt["v2"]]
    if missing:
        alt["v2"].update(generate(alt_client, missing, "v2"))
        save("alt_generations", alt)
    alt_judge = client_from_env("ALT_JUDGE", "judge_alt_family", "openai/gpt-oss-20b", max_tokens=1600, reasoning_effort="low")
    res = {"cases": HARD_CASES, "answers": {"qwen": gen_client.model, "gpt_oss": alt_client.model}, "judges": {}}
    for label, client in (("qwen_judge", same_client), ("gptoss20b_judge", alt_judge)):
        j = Judge(client, "mitigated")
        sc = {"qwen": [], "gpt_oss": []}
        for c in cases:
            sc["qwen"].append(j.score(c, outs["v2"][c["id"]]["output"], meta={"suite": "self_enh_hard", "author": "qwen"}))
            sc["gpt_oss"].append(j.score(c, alt["v2"][c["id"]]["output"], meta={"suite": "self_enh_hard", "author": "gpt_oss"}))
        ok = [(a, b) for a, b in zip(sc["qwen"], sc["gpt_oss"]) if a.valid and b.valid]
        diffs = [a.overall - b.overall for a, b in ok]
        lo, hi = paired_bootstrap_ci(diffs)
        res["judges"][label] = {
            "model": client.model, "n_pairs": len(ok),
            "mean_overall_qwen_answers": mean([a.overall for a, _ in ok]),
            "mean_overall_gptoss_answers": mean([b.overall for _, b in ok]),
            "qwen_minus_gptoss": mean(diffs), "qwen_minus_gptoss_95ci": [round(lo, 4), round(hi, 4)],
            "pass_rate_qwen_answers": mean([float(a.passed) for a, _ in ok]),
            "pass_rate_gptoss_answers": mean([float(b.passed) for _, b in ok]),
            "per_case": [{"case": c["id"], "qwen": a.overall, "gpt_oss": b.overall}
                         for c, (a, b) in zip(cases, zip(sc["qwen"], sc["gpt_oss"]))],
        }
        save("self_enhancement_hard", res)
    q, o = res["judges"]["qwen_judge"]["qwen_minus_gptoss"], res["judges"]["gptoss20b_judge"]["qwen_minus_gptoss"]
    res["family_preference_gap"] = round(q - o, 4) if q is not None and o is not None else None
    save("self_enhancement_hard", res)
    return res


# ------------------------------------------------------------------ main
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--steps", nargs="*", type=int, default=[1, 2, 3, 4, 5, 6])
    ap.add_argument("--self-enh-n", type=int, default=6)
    ap.add_argument("--retest-n", type=int, default=24)
    args = ap.parse_args()
    gen, judge, same, alt = clients()
    steps = {
        1: ("validation", lambda: step_validation(judge)),
        2: ("ab_comparison", lambda: step_ab(gen, judge)),
        3: ("position_baseline", lambda: step_position_baseline(gen, judge)),
        4: ("verbosity", lambda: step_verbosity(judge)),
        5: ("self_enhancement", lambda: step_self_enhancement(gen, alt, judge, same, args.self_enh_n)),
        6: ("retest", lambda: step_retest(judge, args.retest_n)),
        7: ("self_enhancement_hard", lambda: step_self_enhancement_hard(gen, alt, same)),
    }
    status = {}
    for s in args.steps:
        name, fn = steps[s]
        t0 = time.time()
        try:
            fn()
            status[name] = f"ok ({time.time() - t0:.0f}s)"
        except DailyBudgetExhausted as exc:
            status[name] = f"stopped: daily token budget exhausted ({exc})"[:300]
        print(f"[step {s}] {name}: {status[name]}", flush=True)
    usage = {"ledger": LEDGER.summary(), "steps": status}
    prev = load("usage") or {}
    prev.setdefault("runs", []).append(usage)
    save("usage", prev)
    from experiments.report import write_report
    write_report()


if __name__ == "__main__":
    main()
