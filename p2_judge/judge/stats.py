"""Small, dependency-free statistics used in the reports (written out so they can be checked)."""
from __future__ import annotations

import math
import random
import statistics


def cohen_kappa(a: list[bool], b: list[bool]) -> float:
    """Cohen's kappa for two binary raters: (p_o - p_e) / (1 - p_e)."""
    n = len(a)
    if n == 0:
        return float("nan")
    po = sum(x == y for x, y in zip(a, b)) / n
    pa, pb = sum(a) / n, sum(b) / n
    pe = pa * pb + (1 - pa) * (1 - pb)
    return 1.0 if pe == 1 else (po - pe) / (1 - pe)


def confusion(gold: list[bool], pred: list[bool]) -> dict:
    return {"tp": sum(g and p for g, p in zip(gold, pred)), "tn": sum((not g) and (not p) for g, p in zip(gold, pred)),
            "fp": sum((not g) and p for g, p in zip(gold, pred)), "fn": sum(g and (not p) for g, p in zip(gold, pred))}


def auroc(pos: list[float], neg: list[float]) -> float:
    """P(score of a random gold-pass item > score of a random gold-fail item); ties count 0.5."""
    if not pos or not neg:
        return float("nan")
    wins = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return wins / (len(pos) * len(neg))


def sign_test_p(wins: int, losses: int) -> float:
    """Two-sided exact binomial sign test, ties excluded."""
    n = wins + losses
    if n == 0:
        return 1.0
    k = min(wins, losses)
    tail = sum(math.comb(n, i) for i in range(0, k + 1)) / 2 ** n
    return min(1.0, 2 * tail)


def paired_bootstrap_ci(diffs: list[float], iters: int = 5000, seed: int = 7, alpha: float = 0.05) -> tuple[float, float]:
    if not diffs:
        return (float("nan"), float("nan"))
    rng = random.Random(seed)
    n = len(diffs)
    means = sorted(statistics.mean(rng.choice(diffs) for _ in range(n)) for _ in range(iters))
    return means[int(alpha / 2 * iters)], means[int((1 - alpha / 2) * iters) - 1]


def spread(values: list[float], lo: float, hi: float) -> dict:
    """Score-clustering diagnostics on a scale [lo, hi]."""
    if not values:
        return {}
    rounded = [round(v, 2) for v in values]
    mode = statistics.mode(rounded)
    return {"n": len(values), "std_norm": round(statistics.pstdev(values) / (hi - lo), 4),
            "distinct_values": len(set(rounded)), "share_at_mode": round(rounded.count(mode) / len(values), 4),
            "mode": mode, "min": min(values), "max": max(values)}
