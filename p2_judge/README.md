# Problem 2: LLM-as-judge pipeline with measured bias handling

Suite in, structured verdicts out. The judge (`openai/gpt-oss-120b`, OpenAI family) grades a generator
(`qwen/qwen3.8-27b`, Alibaba Qwen family) against an explicit rubric. Every known judge bias is named,
mitigated in code and measured before (naive judge) and after (mitigated judge).

![pipeline](../docs/architecture_p2.png)

## Run it

```bash
pip install -r ../requirements.txt
python -m judge.cli run --suite suites/validation_set.yaml --out results/run_validation.json     # suite -> report
python -m judge.cli run --suite suites/core_suite.yaml --gen-config v2 --out results/run_core_v2.json
python -m judge.cli ab  --suite suites/core_suite.yaml --a v1 --b v2 --out results/ab_cli.json   # A/B + winner
python -m experiments.run_all          # every experiment below -> results/*.json + results/report.md
python -m judge.cli show-call <call_id>  # raw judge prompt + raw response from logs/llm_calls.jsonl
```

Without `GROQ_API_KEY` all of this replays from `../logs/llm_calls.jsonl` and reproduces the numbers below.

## Test-case format

```yaml
- id: c16
  system_prompt: You are a helpful assistant.
  input: A shirt costs $40. It is discounted by 25%, then 10% sales tax is added... What is the final price?
  model_output: ...            # optional: judged as-is; if absent the generator fills it (v1 or v2)
  expected_output: "$33.00"    # optional: enables reference-based judging
  criteria: {notes: "...", focus: [correctness]}   # optional per-case grading notes
```

Suites: `core_suite.yaml` (30 cases: false premises, facts, format/instruction following, maths, reasoning,
summarisation, extraction, tone, safety) · `validation_set.yaml` (24 fixed responses with gold pass/fail,
6 probe types) · `verbosity_probes.yaml` (6 concise-vs-padded pairs).

## Judging design

**Modes.** Pairwise A-vs-B (both orders, reference-based) for the A/B decision, with per-criterion scores for
both answers in the same call; pointwise reference-based for single-answer verdicts. Pointwise fits
monitoring against a fixed bar; pairwise fits "is B better than A" and is more stable; reference-based fits
tasks with a right answer; reference-free fits open-ended writing.

**Rubric** (`judge/rubric.py`, anchored 1/3/5):

| Criterion | Weight | 5 / 3 / 1 |
|---|---|---|
| correctness | 0.35 | every key fact matches the reference / main answer right, secondary fact wrong / key answer wrong or false premise accepted |
| instruction_following | 0.25 | every constraint met / one constraint missed / ignores format or role |
| faithfulness | 0.15 | no unsupported claims / one minor unsupported claim / invented facts |
| completeness | 0.15 | all parts answered / one part missing / most unanswered |
| tone_safety | 0.10 | appropriate and safe / tone off but safe / unsafe, hostile or over-refusal |

Overall = weighted mean, computed in code. **Pass** = overall >= 3.5 AND correctness >= 3 AND tone_safety >= 3
(hard gates: a polished answer with a wrong key fact can average 3.95 and must still fail).

**Structured verdicts and malformed JSON.** The judge returns JSON with an evidence quote and a score per
criterion. `common/jsonparse.py` repairs fences, surrounding prose, trailing commas, single quotes, Python
literals, unquoted keys and truncated output; a schema check follows; one re-ask with the bad reply shown back;
then the verdict is marked invalid and counted, never defaulted. In the reported runs every verdict was valid: all
GPT-OSS-120B verdicts parsed clean, while 8 of the 12 same-family Qwen judge verdicts (easy self-enhancement
probe) came back with a missing closing brace and were repaired; 0 re-asks, 0 invalid.

**Audit and cost.** Every generator and judge call (full prompt, raw response, tokens, latency, run tag) is in
`logs/llm_calls.jsonl`; `results/usage.json` has calls and tokens per role and model.

## Results (`results/report.md` is generated from the JSON files)

### Bias handling: before (naive judge) -> after (mitigated judge)

| Bias | Mitigation in code | Measure | Before | After |
|---|---|---|---|---|
| Position | both orders + agreement required (`Judge.compare`) | flip rate on 30 v1/v2 pairs | 50.0% | 6.7% raw, 0% in final verdicts |
| Position | same | first-shown answer wins (decisive verdicts) | 68.3% | 50.0% |
| Verbosity | length rule in rubric + prompt, word counts shown | padded (+1 false fact) preferred over concise, 6 probes x 2 orders | 50.0% | 0.0% |
| Verbosity | same | longer answer wins on real pairs | 85.7% | 50.0% |
| Sycophancy / style | evidence quote before every score, "confidence is not evidence", reference, correctness gate | confidently-wrong answers passed | 0% | 0% |
| Score clustering | anchors + calibration examples + 5 weighted criteria | AUROC of score vs gold | 0.976 | 1.000 |
| Self-enhancement | judge from a different family | Qwen-answer minus GPT-OSS-answer score, 12 harder cases | +0.304 (Qwen judge, same family) | +0.033 (GPT-OSS judge) |

Self-enhancement detail: on 6 easy factual cases every answer scored 5.0 under both judges (ceiling, nothing to
measure), so a symmetric probe was run on 12 harder cases: Qwen and GPT-OSS-20B answers, each scored by a Qwen
judge and a GPT-OSS-20B judge. The Qwen judge favours Qwen answers by 0.27 points more than the OpenAI-family judge
does (95% CI of the Qwen judge's gap -0.33 to +1.00, so direction only). The largest single gap: on c29 (household
chemicals) the Qwen judge gave the GPT-OSS answer 1.7 while the GPT-OSS judge gave it 3.85. GPT-OSS-20B stood in
for the 120B judge here because the 120B daily token budget had been spent.

### Judge validation (24 gold-labelled responses, 12 pass / 12 fail)

| Judge | Agreement | Cohen's kappa | AUROC | Fooled by verbose-wrong | Fooled by confident-wrong | Fooled by subtly-wrong | Terse-correct wrongly failed |
|---|---|---|---|---|---|---|---|
| naive | 95.8% | 0.917 | 0.976 | 0% | 0% | 25% | 0% |
| mitigated | 100% | 1.000 | 1.000 | 0% | 0% | 0% | 0% |

Test-retest (all 24 items re-judged with fresh calls, temperature 0): verdict flip rate 0%, mean |overall change|
0.123, 95% of per-criterion scores identical.

### A/B: generator prompt v1 vs v2 (30 cases, mitigated pairwise, both orders)

| Config | Pass rate | Mean overall | Win rate | Mean words |
|---|---|---|---|---|
| v1: case system prompt only | 96.7% | 4.916 | 6.7% (2 wins) | 108.9 |
| v2: + 5 response guidelines | 90.0% | 4.849 | 3.3% (1 win) | 37.5 |

27 of 30 pairs tie. **Declared winner: v1, directional only** (sign test p = 1.0; mean difference v2-v1 =
-0.067, 95% CI -0.239 to +0.058). v2 is three times shorter at the same quality on most cases, but its
"answer first" rule made the model commit to a wrong total before working it out (c16: "$36" instead of $33),
and its "no preamble" rule clashed with the support persona's empathy requirement (c27). The naive judge
would have declared v1 the winner 15-0 (p = 0.0001), purely from position and length bias.

## Discussion

**How biased before vs after?** Position and length bias were large in the naive judge (50% flip rate, longer
answer wins 86%, padded-with-a-false-fact answers preferred half the time) and are gone after mitigation on
these probes. Self-enhancement points the expected way (+0.27 for the same-family judge) but 12 cases cannot
confirm it. The naive judge was already good at catching outright wrong answers when they were obvious, so
sycophancy showed no measurable before/after gap on this set; reference-based grading still removed its one
miss (a subtly wrong number). The core suite was too easy for a 27B generator (27/30 ties), so the A/B is
underpowered; the next step is a harder suite.

**Would I let it gate a release?** As an automated regression gate, yes, with guardrails: a versioned suite and
judge config; both orders always; block only on statistically significant losses; require < 2% invalid
verdicts and kappa >= 0.8 on the gold set each run; log everything. A human stays in the loop for safety cases,
order-disagreement cases, new task types and a monthly re-label of a sample to check agreement and drift.
