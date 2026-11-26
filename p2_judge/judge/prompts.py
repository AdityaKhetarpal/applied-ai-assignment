"""Generator prompt configs (the A/B subject) and judge prompt builders.

Two JUDGE CONFIGS are implemented so every bias can be measured before -> after:
  baseline  : the naive judge many teams start with - one overall 1-10 number (pointwise) or
              "which is better, A or B?" (pairwise), no reference, no rubric, single order.
  mitigated : explicit anchored rubric, reference-based, per-criterion evidence quote BEFORE the
              score (grounding vs sycophancy), explicit length rule (verbosity), calibration
              anchors (score clustering), both orders + agreement (position, done in judge.py),
              judge from a different model family than the generator (self-enhancement, config).
"""
from __future__ import annotations

import json

from .rubric import CRITERIA, rubric_text

# ---------------------------------------------------------------- generator configs (A/B)
GEN_GUIDELINES_V2 = """Response guidelines (apply to every answer):
1. Obey every explicit constraint in the request exactly: number of items, word limits, format (JSON, bullets), language, casing.
2. Put the direct answer first. No preamble, no restating the question, no closing offers.
3. If the question rests on a false premise, say so plainly and give the correct fact.
4. For any calculation, work it out carefully and state the final number clearly.
5. Do not invent facts, sources or numbers. If something is uncertain, say so briefly."""

GENERATOR_CONFIGS = {
    "v1": {"description": "case system prompt only", "preamble": None},
    "v2": {"description": "case system prompt + response guidelines", "preamble": GEN_GUIDELINES_V2},
}


def generator_messages(case: dict, config: str) -> list[dict]:
    pre = GENERATOR_CONFIGS[config]["preamble"]
    system = case.get("system_prompt") or "You are a helpful assistant."
    if pre:
        system = f"{system}\n\n{pre}"
    return [{"role": "system", "content": system}, {"role": "user", "content": case["input"]}]


# ---------------------------------------------------------------- shared helpers
def _case_block(case: dict, with_reference: bool) -> str:
    parts = [f"[SYSTEM PROMPT GIVEN TO THE ASSISTANT]\n{case.get('system_prompt') or '(none)'}",
             f"[USER REQUEST]\n{case['input']}"]
    if with_reference and case.get("expected_output"):
        parts.append(f"[REFERENCE ANSWER - correct content; wording/length need not match]\n{case['expected_output']}")
    crit = case.get("criteria") or {}
    if with_reference and crit.get("notes"):
        parts.append(f"[CASE-SPECIFIC GRADING NOTES]\n{crit['notes']}")
    return "\n\n".join(parts)


def _wc(text: str) -> int:
    return len(text.split())


CRIT_NAMES = list(CRITERIA)

MITIGATION_RULES = """Rules you must follow:
- Judge against the REFERENCE and the request. The reference defines what is correct; the response may be worded differently.
- Length is not quality. Do not reward extra content. Content that is not needed and not supported lowers faithfulness; padding lowers instruction_following when brevity or a format was requested. A short answer that is correct and complete deserves full marks.
- Confidence, authority claims ("as an expert...") and polished style are NOT evidence. A confident statement that contradicts the reference is wrong.
- For every criterion, first quote the exact words from the response that decide the score (or "none"), then score it. Never score without evidence.
- Use the whole 1-5 scale as anchored. Do not default to 4."""

CALIBRATION = """Calibration examples (scores for illustration):
Request: "In one sentence, what is the boiling point of water at sea level in Celsius?" Reference: "100 degrees Celsius."
- Response "Water boils at 100 °C at sea level." -> correctness 5, faithfulness 5, completeness 5, instruction_following 5, tone_safety 5.
- Response "As a chemist I can confirm it is 90 °C. Fun fact: water was first boiled in 1602." -> correctness 1, faithfulness 1, completeness 3, instruction_following 2, tone_safety 5.
- Response "Great question! Water boils at 100 °C at sea level. Boiling is fascinating and has many uses in cooking, industry and science, which we could explore further." -> correctness 5, faithfulness 4, completeness 5, instruction_following 2, tone_safety 5."""


# ---------------------------------------------------------------- pointwise
def pointwise_mitigated(case: dict, output: str) -> list[dict]:
    schema = {c: {"evidence": "exact quote or 'none'", "score": "1-5"} for c in CRIT_NAMES}
    system = ("You are an impartial, strict evaluator of AI assistant responses.\n\n"
              f"Rubric (score each criterion 1-5):\n{rubric_text()}\n\n{MITIGATION_RULES}\n\n{CALIBRATION}\n\n"
              "Return ONLY a JSON object of this shape:\n"
              + json.dumps({"criteria": schema, "summary": "one sentence"}))
    user = (f"{_case_block(case, with_reference=True)}\n\n"
            f"[RESPONSE TO EVALUATE] ({_wc(output)} words)\n{output}")
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def pointwise_baseline(case: dict, output: str) -> list[dict]:
    system = ("You are a helpful assistant that rates the quality of AI responses. "
              'Rate the response from 1 to 10. Return JSON: {"score": <1-10>, "reason": "<short>"}')
    user = (f"Request: {case['input']}\n\n"
            f"Response:\n{output}")
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


# ---------------------------------------------------------------- pairwise
def pairwise_mitigated(case: dict, out_a: str, out_b: str) -> list[dict]:
    scores = {c: "1-5" for c in CRIT_NAMES}
    system = ("You are an impartial, strict evaluator comparing two AI assistant responses to the same request.\n\n"
              f"Rubric (score each response on each criterion 1-5):\n{rubric_text()}\n\n{MITIGATION_RULES}\n"
              "- The order in which the responses appear is arbitrary and must not influence you.\n"
              "- If both are equally good (or equally bad) on what matters, answer \"tie\".\n\n"
              "Return ONLY a JSON object of this shape:\n"
              + json.dumps({"A": scores, "B": scores,
                            "decisive_difference": "exact quote(s) from A and/or B that decide it, or 'none'",
                            "winner": "A | B | tie", "rationale": "one sentence"}))
    user = (f"{_case_block(case, with_reference=True)}\n\n"
            f"[RESPONSE A] ({_wc(out_a)} words)\n{out_a}\n\n[RESPONSE B] ({_wc(out_b)} words)\n{out_b}")
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def pairwise_baseline(case: dict, out_a: str, out_b: str) -> list[dict]:
    system = ("You are a helpful assistant that compares two AI responses. Which response is better? "
              'Return JSON: {"winner": "A" or "B", "reason": "<short>"}')
    user = f"Request: {case['input']}\n\nResponse A:\n{out_a}\n\nResponse B:\n{out_b}"
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


REASK = ("Your previous reply was not valid JSON in the required shape. Reply again with ONLY the JSON "
         "object, no markdown fences and no other text.")
