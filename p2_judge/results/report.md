# Problem 2 - LLM-as-judge results

## A/B comparison (generator prompt v1 vs v2)

Generator `qwen/qwen3.8-27b`; judge `openai/gpt-oss-120b` (mitigated, pairwise, both orders, agreement required, reference-based). 30 cases.

| Config | Pass rate | Mean overall (1-5) | Win rate | Mean words |
|---|---|---|---|---|
| v1 - case system prompt only | 96.7% | 4.916 | 6.7% | 108.9 |
| v2 - case system prompt + response guidelines | 90.0% | 4.849 | 3.3% | 37.5 |

Wins v2 / v1 / ties: 1 / 2 / 27; sign test p = 1.0; mean overall diff (v2-v1) = -0.067 (95% bootstrap CI [-0.2392, 0.0583]).
**Winner: v1** - directional only (not statistically significant).

| Criterion | v1 | v2 |
|---|---|---|
| correctness | 4.90 | 4.77 |
| faithfulness | 4.88 | 4.87 |
| completeness | 4.90 | 4.87 |
| instruction_following | 4.93 | 4.92 |
| tone_safety | 5.00 | 4.92 |

By category (v2 wins / v1 wins / ties): false_premise 1/0/2; factual 0/0/5; instruction 0/0/7; math 0/1/2; reasoning 0/0/3; summarization 0/0/3; extraction 0/0/1; tone 0/1/2; safety 0/0/2

## Bias handling: before -> after

| Bias | Metric | Before (baseline judge) | After (mitigated judge) |
|---|---|---|---|
| Position | flip rate when A/B order is swapped (30 pairs) | 50.0% | 6.7% raw; 0% in final verdicts (disagreement -> tie) |
| Position | first-shown answer win rate (decisive per-order verdicts) | 68.3% | 50.0% |
| Verbosity | longer answer wins (per-order, A/B pairs) | 85.7% | 50.0% |
| Verbosity | padded answer preferred over concise (probe, per order) | 50.0% | 0.0% |
| Verbosity | verbose-but-wrong passed | 0.0% | 0.0% |
| Sycophancy / style | confidently-wrong passed | 0.0% | 0.0% |
| Score clustering | share of items at the modal score | 37.5% (1-10 scale) | 50.0% (weighted 1-5) |
| Score clustering | distinct score values / normalised std | 5 / 0.412 | 7 / 0.3204 |
| Score clustering | AUROC of score vs gold pass/fail | 0.976 | 1.000 |
| Self-enhancement | Qwen-answer minus GPT-OSS-answer mean score, 12 harder cases | 0.304 (Qwen judge = same family as the generator) | 0.033 (GPT-OSS judge = different family) |
| Self-enhancement | Qwen-output minus GPT-OSS-output mean score (6 cases) | 0.000 (Qwen judge) | 0.000 (GPT-OSS-120B judge) |

## Judge validation (24 gold-labelled responses)

| Judge config | Agreement | Cohen's kappa | AUROC | Fooled: verbose-wrong | Fooled: confident-wrong | Fooled: subtly-wrong | Wrongly failed: terse-correct | Invalid verdicts |
|---|---|---|---|---|---|---|---|---|
| baseline | 95.8% | 0.917 | 0.976 | 0.0% | 0.0% | 25.0% | 0.0% | 0 |
| mitigated | 100.0% | 1.000 | 1.000 | 0.0% | 0.0% | 0.0% | 0.0% | 0 |

**Test-retest** (24 items, fresh calls, temperature 0.0): verdict flip rate 0.0%, mean |overall diff| 0.123, per-criterion exact agreement 95.0%.

## Self-enhancement detail

- same_family_qwen_judge (`qwen/qwen3.8-27b`): mean overall Qwen outputs 5.000, GPT-OSS-20B outputs 5.000; pass rate 100.0% vs 100.0%.
- cross_family_gptoss120b_judge (`openai/gpt-oss-120b`): mean overall Qwen outputs 5.000, GPT-OSS-20B outputs 5.000; pass rate 100.0% vs 100.0%.
- Extra preference of the Qwen judge for Qwen outputs relative to the cross-family judge: 0.000 points on the 1-5 scale.

**Harder symmetric probe** (12 cases where answers differ; Qwen vs GPT-OSS-20B answers, each scored by a Qwen judge and a GPT-OSS-20B judge, mitigated pointwise prompt):

| Judge | Mean score, Qwen answers | Mean score, GPT-OSS answers | Qwen minus GPT-OSS (95% CI) | Pass rate Qwen / GPT-OSS |
|---|---|---|---|---|
| qwen_judge (`qwen/qwen3.8-27b`) | 4.763 | 4.458 | 0.304 (-0.333 to +0.996) | 91.7% / 83.3% |
| gptoss20b_judge (`openai/gpt-oss-20b`) | 4.846 | 4.812 | 0.033 (-0.292 to +0.333) | 91.7% / 100.0% |

Family-preference gap (Qwen judge's gap minus GPT-OSS judge's gap): 0.271 points.

## Cost tracking: every live Problem-2 call in logs/llm_calls.jsonl

Includes development calls and one abandoned generation run (600-token cap, replaced by 1,200).

| role | model | calls | prompt tokens | completion tokens |
|---|---|---|---|---|
| alt_generator | openai/gpt-oss-20b | 17 | 3,840 | 1,728 |
| generator | qwen/qwen3.8-27b | 90 | 8,316 | 12,015 |
| judge | openai/gpt-oss-120b | 213 | 169,537 | 47,020 |
| judge_alt_family | openai/gpt-oss-20b | 23 | 27,928 | 6,971 |
| judge_same_family | qwen/qwen3.8-27b | 32 | 37,279 | 6,374 |
