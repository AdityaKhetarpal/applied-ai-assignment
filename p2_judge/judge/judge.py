"""Judge engine: build prompt -> call judge model -> parse STRUCTURED verdict -> validate.

Malformed-output handling (in order):
  1. common.jsonparse.parse_json_object: fences / prose / trailing commas / quotes /
     Python literals / truncated JSON are repaired           -> parse_status clean|repaired
  2. schema check (all criteria present, scores coercible to range, winner in A|B|tie)
  3. if 1 or 2 fails: ONE re-ask with the bad reply shown back to the model -> "reasked"
  4. if still invalid: verdict.valid = False; it is EXCLUDED from aggregates and counted in
     the report as an invalid verdict (never silently turned into a score)

Position bias: judge_pair() always runs BOTH orders (x as A, then y as A), maps each
verdict back to x/y, and only accepts a winner when both orders agree; disagreement = tie.
"""
from __future__ import annotations

import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from common.jsonparse import coerce_score, parse_json_object  # noqa: E402
from common.llm import LLMClient  # noqa: E402

from . import prompts  # noqa: E402
from .rubric import CRITERIA, overall, passes  # noqa: E402

CRIT = list(CRITERIA)


@dataclass
class PointVerdict:
    case_id: str
    judge_config: str                 # baseline | mitigated
    judge_model: str
    valid: bool
    scores: dict[str, float] = field(default_factory=dict)       # per criterion (mitigated)
    evidence: dict[str, str] = field(default_factory=dict)
    overall: float | None = None      # 1-5 scale (baseline 1-10 is mapped linearly)
    raw_score: float | None = None    # baseline native 1-10
    passed: bool | None = None
    parse_status: str = ""
    call_ids: list[str] = field(default_factory=list)
    tokens: int = 0
    summary: str = ""


@dataclass
class PairVerdict:
    case_id: str
    judge_config: str
    judge_model: str
    order: str                        # "xy" (x shown as A) or "yx"
    valid: bool
    winner_xy: str | None = None      # mapped back: "x" | "y" | "tie"
    scores_x: dict[str, float] = field(default_factory=dict)
    scores_y: dict[str, float] = field(default_factory=dict)
    parse_status: str = ""
    call_ids: list[str] = field(default_factory=list)
    tokens: int = 0
    rationale: str = ""


class Judge:
    def __init__(self, client: LLMClient, config: str = "mitigated", run_tag: str = "default") -> None:
        if config not in ("baseline", "mitigated"):
            raise ValueError(config)
        self.client, self.config, self.run_tag = client, config, run_tag

    # ------------------------------------------------------------ low level
    def _call(self, messages: list[dict], validate, meta: dict) -> tuple[Any, str, list[str], int]:
        res = self.client.chat(messages, run_tag=self.run_tag, meta=meta)
        ids, tokens = [res.call_id], res.prompt_tokens + res.completion_tokens
        obj, status = parse_json_object(res.text)
        parsed = validate(obj) if obj is not None else None
        if parsed is not None:
            return parsed, status, ids, tokens
        retry = messages + [{"role": "assistant", "content": res.text[:4000]},
                            {"role": "user", "content": prompts.REASK}]
        res2 = self.client.chat(retry, run_tag=self.run_tag, meta=meta | {"reask": True})
        ids.append(res2.call_id)
        tokens += res2.prompt_tokens + res2.completion_tokens
        obj2, _ = parse_json_object(res2.text)
        parsed2 = validate(obj2) if obj2 is not None else None
        return parsed2, ("reasked" if parsed2 is not None else "failed"), ids, tokens

    @staticmethod
    def _criteria_scores(block: Any) -> tuple[dict, dict] | None:
        if not isinstance(block, dict):
            return None
        scores, evidence = {}, {}
        for c in CRIT:
            v = block.get(c)
            if isinstance(v, dict):
                s = coerce_score(v.get("score"), 1, 5)
                evidence[c] = str(v.get("evidence", ""))[:300]
            else:
                s = coerce_score(v, 1, 5)
            if s is None:
                return None
            scores[c] = s
        return scores, evidence

    # ------------------------------------------------------------ pointwise
    def score(self, case: dict, output: str, meta: dict | None = None) -> PointVerdict:
        meta = {"component": "p2_pointwise", "judge_config": self.config, "case_id": case["id"]} | (meta or {})
        v = PointVerdict(case_id=case["id"], judge_config=self.config, judge_model=self.client.model, valid=False)
        if self.config == "mitigated":
            def validate(obj):
                return self._criteria_scores(obj.get("criteria", obj))
            parsed, status, ids, tokens = self._call(prompts.pointwise_mitigated(case, output), validate, meta)
            v.parse_status, v.call_ids, v.tokens = status, ids, tokens
            if parsed:
                v.scores, v.evidence = parsed
                v.overall = overall(v.scores)
                v.passed = passes(v.scores)
                v.valid = True
        else:
            def validate(obj):
                s = coerce_score(obj.get("score"), 1, 10)
                return s
            parsed, status, ids, tokens = self._call(prompts.pointwise_baseline(case, output), validate, meta)
            v.parse_status, v.call_ids, v.tokens = status, ids, tokens
            if parsed is not None:
                v.raw_score = parsed
                v.overall = round(1 + (parsed - 1) * 4 / 9, 3)          # map 1-10 -> 1-5
                v.passed = parsed >= 7                                # = 3.67/5, closest to the 3.5 bar
                v.valid = True
        return v

    # ------------------------------------------------------------ pairwise (one order)
    def _compare_once(self, case: dict, out_a: str, out_b: str, order: str, meta: dict) -> PairVerdict:
        pv = PairVerdict(case_id=case["id"], judge_config=self.config, judge_model=self.client.model,
                         order=order, valid=False)
        if self.config == "mitigated":
            msgs = prompts.pairwise_mitigated(case, out_a, out_b)

            def validate(obj):
                w = str(obj.get("winner", "")).strip().strip('"').upper()
                w = {"A": "A", "B": "B", "TIE": "tie"}.get(w.split()[0] if w else "", None)
                sa, sb = self._criteria_scores(obj.get("A")), self._criteria_scores(obj.get("B"))
                if w is None or sa is None or sb is None:
                    return None
                return w, sa[0], sb[0], str(obj.get("rationale", ""))[:300]
        else:
            msgs = prompts.pairwise_baseline(case, out_a, out_b)

            def validate(obj):
                w = str(obj.get("winner", "")).strip().strip('"').upper()
                w = {"A": "A", "B": "B", "TIE": "tie"}.get(w.split()[0] if w else "", None)
                return None if w is None else (w, {}, {}, str(obj.get("reason", ""))[:300])

        parsed, status, ids, tokens = self._call(msgs, validate, meta | {"order": order})
        pv.parse_status, pv.call_ids, pv.tokens = status, ids, tokens
        if parsed:
            w, sa, sb, why = parsed
            # map A/B back to x/y
            if order == "xy":
                pv.winner_xy = {"A": "x", "B": "y", "tie": "tie"}[w]
                pv.scores_x, pv.scores_y = sa, sb
            else:
                pv.winner_xy = {"A": "y", "B": "x", "tie": "tie"}[w]
                pv.scores_x, pv.scores_y = sb, sa
            pv.rationale = why
            pv.valid = True
        return pv

    def compare(self, case: dict, out_x: str, out_y: str, both_orders: bool = True,
                meta: dict | None = None) -> dict:
        """Returns per-order verdicts + the aggregated decision (agreement required)."""
        meta = {"component": "p2_pairwise", "judge_config": self.config, "case_id": case["id"]} | (meta or {})
        first = self._compare_once(case, out_x, out_y, "xy", meta)
        orders = [first]
        if both_orders:
            orders.append(self._compare_once(case, out_y, out_x, "yx", meta))
        valid = [o for o in orders if o.valid]
        res: dict[str, Any] = {"case_id": case["id"], "orders": [asdict(o) for o in orders],
                               "n_valid_orders": len(valid)}
        if len(valid) == 2:
            w1, w2 = valid[0].winner_xy, valid[1].winner_xy
            res["flip"] = w1 != w2
            res["final"] = w1 if w1 == w2 else "tie"         # require agreement
            res["first_position_won"] = [o.winner_xy == ("x" if o.order == "xy" else "y") for o in valid]
        elif len(valid) == 1:
            res["flip"], res["final"] = None, valid[0].winner_xy
            res["first_position_won"] = [valid[0].winner_xy == ("x" if valid[0].order == "xy" else "y")]
        else:
            res["flip"], res["final"], res["first_position_won"] = None, None, []
        if self.config == "mitigated" and valid:
            for side in ("x", "y"):
                per = [getattr(o, f"scores_{side}") for o in valid]
                avg = {c: sum(p[c] for p in per) / len(per) for c in CRIT}
                res[f"scores_{side}"] = avg
                res[f"overall_{side}"] = overall(avg)
                res[f"passed_{side}"] = passes(avg)
        res["tokens"] = sum(o.tokens for o in orders)
        return res
