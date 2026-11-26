"""Retrieval + answer metrics, written out explicitly so they can be checked by hand.

Relevance model
  Each answerable question has 1+ evidence spans (doc_id, char_start, char_end) located in
  the loaded document text. A retrieved chunk is RELEVANT to an evidence span when it is
  from the same document and its char span covers >= COVER (50%) of the evidence span.

Definitions (all @k, averaged over answerable questions)
  hit_rate      = 1 if any of the top-k chunks is relevant, else 0
  recall        = (# evidence spans covered by >= 1 top-k chunk) / (# evidence spans)
  mrr           = 1 / rank of the first relevant chunk (0 if none in top-k)
  ndcg          = DCG / IDCG with binary gains; DCG = sum rel_i / log2(i+1);
                  IDCG uses min(k, # relevant chunks in the WHOLE index)
  precision     = (# relevant chunks in top-k) / k
  context_precision (RAGAS-style, rank-aware)
                = sum_i [precision@i * rel_i] / (# relevant chunks in top-k)   (0 if none)
"""
from __future__ import annotations

import math
import re
import string
from collections import Counter

COVER = 0.5


def norm_for_match(s: str) -> tuple[str, list[int]]:
    """Lowercase, drop markdown emphasis (*, _, `), unify quotes, collapse whitespace.
    Returns the normalised string and a map from normalised index -> original index."""
    out_chars, idx_map, prev_space = [], [], False
    table = {"“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-"}
    for i, ch in enumerate(s):
        ch = table.get(ch, ch)
        if ch in "*_`":
            continue
        if ch.isspace():
            if prev_space:
                continue
            ch, prev_space = " ", True
        else:
            prev_space = False
        out_chars.append(ch.lower())
        idx_map.append(i)
    return "".join(out_chars), idx_map


def locate(doc_text: str, quote: str) -> tuple[int, int] | None:
    """Char span of `quote` in the original doc text, tolerant to whitespace/markdown."""
    nd, idx = norm_for_match(doc_text)
    nq, _ = norm_for_match(quote)
    nq = nq.strip()
    pos = nd.find(nq)
    if pos < 0:
        return None
    return idx[pos], idx[pos + len(nq) - 1] + 1


def covers(chunk: tuple[str, int, int], ev: tuple[str, int, int]) -> bool:
    c_doc, c_s, c_e = chunk
    e_doc, e_s, e_e = ev
    if c_doc != e_doc:
        return False
    overlap = max(0, min(c_e, e_e) - max(c_s, e_s))
    return overlap >= COVER * (e_e - e_s)


def retrieval_metrics(retrieved: list[tuple[str, int, int]], evidence: list[tuple[str, int, int]],
                      n_relevant_in_index: int, k: int) -> dict:
    top = retrieved[:k]
    rel = [any(covers(c, ev) for ev in evidence) for c in top]
    covered = [any(covers(c, ev) for c in top) for ev in evidence]
    first = next((i for i, r in enumerate(rel, start=1) if r), None)
    dcg = sum(1.0 / math.log2(i + 1) for i, r in enumerate(rel, start=1) if r)
    ideal_n = min(k, max(n_relevant_in_index, 1))
    idcg = sum(1.0 / math.log2(i + 1) for i in range(1, ideal_n + 1))
    n_rel_top = sum(rel)
    ctx_prec = 0.0
    if n_rel_top:
        hits_so_far = 0
        for i, r in enumerate(rel, start=1):
            if r:
                hits_so_far += 1
                ctx_prec += hits_so_far / i
        ctx_prec /= n_rel_top
    return {
        "hit": float(first is not None),
        "recall": sum(covered) / len(covered),
        "mrr": 1.0 / first if first else 0.0,
        "ndcg": dcg / idcg if idcg else 0.0,
        "precision": n_rel_top / k,
        "context_precision": ctx_prec,
        "first_relevant_rank": first,
    }


# ------------------------------------------------------------------ EM / F1 (SQuAD style)
def _normalize_answer(s) -> str:
    s = str(s).lower()
    s = re.sub(r"\[\d+\]", " ", s)                                  # drop citation markers
    s = "".join(ch for ch in s if ch not in set(string.punctuation) - {"%"})
    s = re.sub(r"\b(a|an|the)\b", " ", s)
    return " ".join(s.split())


def exact_match(pred: str, gold: str) -> float:
    return float(_normalize_answer(pred) == _normalize_answer(gold))


def f1(pred: str, gold: str) -> float:
    p, g = _normalize_answer(pred).split(), _normalize_answer(gold).split()
    if not p or not g:
        return float(p == g)
    common = Counter(p) & Counter(g)
    same = sum(common.values())
    if same == 0:
        return 0.0
    prec, rec = same / len(p), same / len(g)
    return 2 * prec * rec / (prec + rec)


def gold_token_recall(pred: str, gold: str) -> float:
    """Share of gold-answer tokens that appear in the prediction (lenient 'contains' measure)."""
    p, g = set(_normalize_answer(pred).split()), _normalize_answer(gold).split()
    return sum(t in p for t in g) / len(g) if g else 0.0


def percentile(values: list[float], q: float) -> float:
    """Nearest-rank-with-interpolation percentile (same as numpy 'linear')."""
    if not values:
        return float("nan")
    v = sorted(values)
    pos = (len(v) - 1) * q
    lo, hi = math.floor(pos), math.ceil(pos)
    return v[lo] + (v[hi] - v[lo]) * (pos - lo)
