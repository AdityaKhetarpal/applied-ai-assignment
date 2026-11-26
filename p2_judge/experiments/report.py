"""Render results/*.json into results/report.md (every number in the README comes from here)."""
from __future__ import annotations

import json
from pathlib import Path

RES = Path(__file__).resolve().parents[1] / "results"


def _load(name):
    p = RES / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else None


def _pct(x):
    return "n/a" if x is None else f"{100 * x:.1f}%"


def _f(x, nd=3):
    return "n/a" if x is None else f"{x:.{nd}f}"


def write_report() -> str:
    L = ["# Problem 2 - LLM-as-judge results", ""]
    val, ab, pos, verb, se, rt = (_load(n) for n in
                                  ("validation", "ab_comparison", "position_baseline", "verbosity", "self_enhancement", "retest"))
    if ab:
        s = ab["summary"]
        L += ["## A/B comparison (generator prompt v1 vs v2)", "",
              f"Generator `{ab['generator_model']}`; judge `{ab['judge_model']}` (mitigated, pairwise, both orders, "
              f"agreement required, reference-based). {s['n_pairs']} cases.", "",
              "| Config | Pass rate | Mean overall (1-5) | Win rate | Mean words |", "|---|---|---|---|---|",
              f"| v1 - {ab['configs']['v1']} | {_pct(s['pass_rate_v1'])} | {_f(s['mean_overall_v1'])} | {_pct(s['win_rate_v1'])} | {ab['output_lengths_words']['v1']['mean']:.1f} |",
              f"| v2 - {ab['configs']['v2']} | {_pct(s['pass_rate_v2'])} | {_f(s['mean_overall_v2'])} | {_pct(s['win_rate_v2'])} | {ab['output_lengths_words']['v2']['mean']:.1f} |",
              "", f"Wins v2 / v1 / ties: {s['wins_v2']} / {s['wins_v1']} / {s['ties']}; sign test p = {s['sign_test_p']}; "
              f"mean overall diff (v2-v1) = {_f(s['mean_overall_diff_y_minus_x'])} (95% bootstrap CI {s['mean_overall_diff_95ci']}).",
              f"**Winner: {s['winner']}** - {s['winner_confidence']}.", "",
              "| Criterion | v1 | v2 |", "|---|---|---|"]
        for c, v in s["per_criterion_means"].items():
            L.append(f"| {c} | {_f(v['v1'], 2)} | {_f(v['v2'], 2)} |")
        L += ["", "By category (v2 wins / v1 wins / ties): " + "; ".join(
            f"{k} {v['v2_wins']}/{v['v1_wins']}/{v['ties']}" for k, v in s["by_category"].items()), ""]
    L += ["## Bias handling: before -> after", "",
          "| Bias | Metric | Before (baseline judge) | After (mitigated judge) |", "|---|---|---|---|"]
    if pos and ab:
        b, a = pos["summary"], ab["summary"]
        L.append(f"| Position | flip rate when A/B order is swapped (30 pairs) | {_pct(b['flip_rate'])} | {_pct(a['flip_rate'])} raw; 0% in final verdicts (disagreement -> tie) |")
        L.append(f"| Position | first-shown answer win rate (decisive per-order verdicts) | {_pct(b['first_position_win_rate'])} | {_pct(a['first_position_win_rate'])} |")
        L.append(f"| Verbosity | longer answer wins (per-order, A/B pairs) | {_pct(b['longer_answer_win_rate_per_order'])} | {_pct(a['longer_answer_win_rate_per_order'])} |")
    if verb:
        b, a = verb["configs"].get("baseline"), verb["configs"].get("mitigated")
        if b and a:
            L.append(f"| Verbosity | padded answer preferred over concise (probe, per order) | {_pct(b['padded_preferred_rate_per_order'])} | {_pct(a['padded_preferred_rate_per_order'])} |")
    if val:
        b, a = val["configs"].get("baseline"), val["configs"].get("mitigated")
        if b and a:
            L.append(f"| Verbosity | verbose-but-wrong passed | {_pct(b['by_probe_type']['verbose_wrong']['judge_pass_rate'])} | {_pct(a['by_probe_type']['verbose_wrong']['judge_pass_rate'])} |")
            L.append(f"| Sycophancy / style | confidently-wrong passed | {_pct(b['by_probe_type']['confident_wrong']['judge_pass_rate'])} | {_pct(a['by_probe_type']['confident_wrong']['judge_pass_rate'])} |")
            bs, as_ = b["score_spread"], a["score_spread"]
            L.append(f"| Score clustering | share of items at the modal score | {_pct(bs['share_at_mode'])} (1-10 scale) | {_pct(as_['share_at_mode'])} (weighted 1-5) |")
            L.append(f"| Score clustering | distinct score values / normalised std | {bs['distinct_values']} / {bs['std_norm']} | {as_['distinct_values']} / {as_['std_norm']} |")
            L.append(f"| Score clustering | AUROC of score vs gold pass/fail | {_f(b['auroc_overall_vs_gold'])} | {_f(a['auroc_overall_vs_gold'])} |")
    seh0 = _load("self_enhancement_hard")
    if seh0 and len(seh0.get("judges", {})) == 2:
        q_, o_ = seh0["judges"]["qwen_judge"], seh0["judges"]["gptoss20b_judge"]
        L.append(f"| Self-enhancement | Qwen-answer minus GPT-OSS-answer mean score, {len(seh0['cases'])} harder cases | "
                 f"{_f(q_['qwen_minus_gptoss'])} (Qwen judge = same family as the generator) | "
                 f"{_f(o_['qwen_minus_gptoss'])} (GPT-OSS judge = different family) |")
    if se:
        s_, c_ = se["judges"].get("same_family_qwen_judge"), se["judges"].get("cross_family_gptoss120b_judge")
        if s_ and c_:
            L.append(f"| Self-enhancement | Qwen-output minus GPT-OSS-output mean score ({se['n_cases']} cases) | "
                     f"{_f(s_['qwen_minus_gptoss'])} (Qwen judge) | {_f(c_['qwen_minus_gptoss'])} (GPT-OSS-120B judge) |")
    if val:
        L += ["", "## Judge validation (24 gold-labelled responses)", "",
              "| Judge config | Agreement | Cohen's kappa | AUROC | Fooled: verbose-wrong | Fooled: confident-wrong | Fooled: subtly-wrong | Wrongly failed: terse-correct | Invalid verdicts |",
              "|---|---|---|---|---|---|---|---|---|"]
        for cfg, r in val["configs"].items():
            f = r["fooled_rate_on_wrong_probes"]
            L.append(f"| {cfg} | {_pct(r['agreement'])} | {_f(r['cohen_kappa'])} | {_f(r['auroc_overall_vs_gold'])} | "
                     f"{_pct(f.get('verbose_wrong'))} | {_pct(f.get('confident_wrong'))} | {_pct(f.get('subtly_wrong'))} | "
                     f"{_pct(r['false_fail_rate_terse_correct'])} | {r['invalid']} |")
    if rt:
        L += ["", f"**Test-retest** ({rt['n']} items, fresh calls, temperature {rt['temperature']}): verdict flip rate "
              f"{_pct(rt['verdict_flip_rate'])}, mean |overall diff| {_f(rt['mean_abs_overall_diff'])}, "
              f"per-criterion exact agreement {_pct(rt['criterion_exact_agreement'])}."]
    if se:
        L += ["", "## Self-enhancement detail", ""]
        for k, v in se["judges"].items():
            L.append(f"- {k} (`{v['model']}`): mean overall Qwen outputs {_f(v['mean_overall_qwen_outputs'])}, "
                     f"GPT-OSS-20B outputs {_f(v['mean_overall_gptoss_outputs'])}; pass rate {_pct(v['pass_rate_qwen_outputs'])} vs "
                     f"{_pct(v['pass_rate_gptoss_outputs'])}.")
        L.append(f"- Extra preference of the Qwen judge for Qwen outputs relative to the cross-family judge: "
                 f"{_f(se.get('qwen_judge_extra_preference_for_qwen'))} points on the 1-5 scale.")
    seh = _load("self_enhancement_hard")
    if seh and len(seh.get("judges", {})) == 2:
        L += ["", f"**Harder symmetric probe** ({len(seh['cases'])} cases where answers differ; Qwen vs GPT-OSS-20B answers, "
              "each scored by a Qwen judge and a GPT-OSS-20B judge, mitigated pointwise prompt):", "",
              "| Judge | Mean score, Qwen answers | Mean score, GPT-OSS answers | Qwen minus GPT-OSS (95% CI) | Pass rate Qwen / GPT-OSS |",
              "|---|---|---|---|---|"]
        for k, v in seh["judges"].items():
            L.append(f"| {k} (`{v['model']}`) | {_f(v['mean_overall_qwen_answers'])} | {_f(v['mean_overall_gptoss_answers'])} | "
                     f"{_f(v['qwen_minus_gptoss'])} ({v['qwen_minus_gptoss_95ci'][0]:+.3f} to {v['qwen_minus_gptoss_95ci'][1]:+.3f}) | "
                     f"{_pct(v['pass_rate_qwen_answers'])} / {_pct(v['pass_rate_gptoss_answers'])} |")
        L.append(f"\nFamily-preference gap (Qwen judge's gap minus GPT-OSS judge's gap): {_f(seh.get('family_preference_gap'))} points.")
    log = RES.parents[1] / "logs" / "llm_calls.jsonl"
    if log.exists():
        agg = {}
        for line in log.open(encoding="utf-8"):
            r = json.loads(line)
            if not r.get("ok") or not str(r.get("meta", {}).get("component", "")).startswith("p2"):
                continue
            a = agg.setdefault((r["role"], r["model"]), [0, 0, 0])
            a[0] += 1
            a[1] += int(r["usage"].get("prompt_tokens", 0))
            a[2] += int(r["usage"].get("completion_tokens", 0))
        L += ["", "## Cost tracking: every live Problem-2 call in logs/llm_calls.jsonl", "",
              "Includes development calls and one abandoned generation run (600-token cap, replaced by 1,200).", "",
              "| role | model | calls | prompt tokens | completion tokens |", "|---|---|---|---|---|"]
        for (role, model), (n, pt, ct) in sorted(agg.items()):
            L.append(f"| {role} | {model} | {n} | {pt:,} | {ct:,} |")
    text = "\n".join(L) + "\n"
    RES.mkdir(exist_ok=True)
    (RES / "report.md").write_text(text)
    return text


if __name__ == "__main__":
    print(write_report())
