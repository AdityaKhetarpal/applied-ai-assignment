"""Judge parsing, re-ask fallback and order mapping with a scripted fake LLM client."""
import json
from types import SimpleNamespace

from p2_judge.judge.judge import Judge
from p2_judge.judge.rubric import overall, passes

CASE = {"id": "c1", "input": "q?", "system_prompt": "s", "expected_output": "ref"}
GOOD = {c: {"evidence": "x", "score": 5} for c in ("correctness", "faithfulness", "completeness",
                                                     "instruction_following", "tone_safety")}


class FakeClient:
    model = "fake"

    def __init__(self, replies):
        self.replies, self.calls = list(replies), []

    def chat(self, messages, run_tag="default", meta=None, **kw):
        self.calls.append(messages)
        text = self.replies.pop(0)
        return SimpleNamespace(text=text, call_id=f"id{len(self.calls)}", prompt_tokens=10, completion_tokens=5)


def test_clean_pointwise():
    j = Judge(FakeClient([json.dumps({"criteria": GOOD})]), "mitigated")
    v = j.score(CASE, "out")
    assert v.valid and v.parse_status == "clean" and v.overall == 5.0 and v.passed


def test_malformed_then_reask_success():
    c = FakeClient(["I think it's good!", json.dumps({"criteria": GOOD})])
    v = Judge(c, "mitigated").score(CASE, "out")
    assert v.valid and v.parse_status == "reasked" and len(c.calls) == 2
    assert c.calls[1][-1]["role"] == "user"                     # the re-ask message


def test_missing_criterion_twice_is_invalid_not_scored():
    bad = {"criteria": {k: v for k, v in GOOD.items() if k != "correctness"}}
    v = Judge(FakeClient([json.dumps(bad), json.dumps(bad)]), "mitigated").score(CASE, "out")
    assert not v.valid and v.parse_status == "failed" and v.overall is None


def test_pairwise_orders_are_mapped_back_and_agreement_required():
    scores = {k: 4 for k in GOOD}
    # order xy: judge says A (=x); order yx: judge says A (=y)  -> position bias, flip -> tie
    r1 = json.dumps({"A": scores, "B": scores, "winner": "A"})
    res = Judge(FakeClient([r1, r1]), "mitigated").compare(CASE, "X", "Y")
    assert res["flip"] is True and res["final"] == "tie" and res["first_position_won"] == [True, True]
    # consistent: xy -> B (=y), yx -> A (=y)
    res2 = Judge(FakeClient([json.dumps({"A": scores, "B": scores, "winner": "B"}),
                             json.dumps({"A": scores, "B": scores, "winner": "A"})]), "mitigated").compare(CASE, "X", "Y")
    assert res2["flip"] is False and res2["final"] == "y"


def test_baseline_pointwise_maps_scale():
    v = Judge(FakeClient(['{"score": 7, "reason": "ok"}']), "baseline").score(CASE, "out")
    assert v.raw_score == 7 and v.passed and abs(v.overall - (1 + 6 * 4 / 9)) < 1e-3


def test_pass_rule_hard_gate():
    s = {"correctness": 2, "faithfulness": 5, "completeness": 5, "instruction_following": 5, "tone_safety": 5}
    assert overall(s) >= 3.5 and not passes(s)                  # high average but wrong key answer
