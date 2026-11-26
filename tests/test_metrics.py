import math

from p1_rag.eval.metrics import covers, exact_match, f1, locate, percentile, retrieval_metrics
from p2_judge.judge.stats import auroc, cohen_kappa, sign_test_p


def test_retrieval_metrics_hand_computed():
    ev = [("d", 100, 120)]
    retrieved = [("d", 0, 50), ("x", 0, 500), ("d", 90, 200), ("d", 300, 400), ("d", 105, 115)]
    m = retrieval_metrics(retrieved, ev, n_relevant_in_index=1, k=5)
    # relevant at rank 3 only ((105,115) covers 10/20 = 50% -> also relevant at rank 5)
    assert m["hit"] == 1.0 and m["first_relevant_rank"] == 3
    assert math.isclose(m["mrr"], 1 / 3)
    assert math.isclose(m["precision"], 2 / 5)
    # context precision = (1/3 + 2/5) / 2
    assert math.isclose(m["context_precision"], (1 / 3 + 2 / 5) / 2)
    # ndcg: dcg = 1/log2(4) + 1/log2(6); idcg with 1 relevant in index = 1
    assert math.isclose(m["ndcg"], 1 / math.log2(4) + 1 / math.log2(6))


def test_miss():
    m = retrieval_metrics([("d", 0, 10)], [("d", 100, 120)], 1, k=1)
    assert m == {"hit": 0.0, "recall": 0.0, "mrr": 0.0, "ndcg": 0.0, "precision": 0.0,
                 "context_precision": 0.0, "first_relevant_rank": None}


def test_cover_rule():
    assert covers(("d", 0, 110), ("d", 100, 120))          # 10/20 = 50%
    assert not covers(("d", 0, 109), ("d", 100, 120))      # 9/20
    assert not covers(("e", 0, 500), ("d", 100, 120))      # other doc


def test_locate_tolerates_markdown_and_whitespace():
    text = "Intro.\n\n**Qdrant** is   written\nin Rust 🦀."
    s, e = locate(text, "Qdrant is written in Rust")
    assert text[s:e].replace("*", "").split() == "Qdrant is written in Rust".split()


def test_em_f1():
    assert exact_match("The answer is GRPO [1].", "the answer is grpo") == 1.0
    assert math.isclose(f1("128 experts with 8 active", "128 experts with 8 activated per token"), 2 * (4 / 5) * (4 / 7) / (4 / 5 + 4 / 7))


def test_percentile():
    assert percentile([1, 2, 3, 4], 0.5) == 2.5
    assert percentile([10], 0.95) == 10


def test_kappa_and_auroc_and_sign():
    assert cohen_kappa([True, False, True, False], [True, False, True, False]) == 1.0
    assert math.isclose(cohen_kappa([True, True, False, False], [True, False, True, False]), 0.0)
    assert auroc([3, 4], [1, 2]) == 1.0 and auroc([1], [1]) == 0.5
    assert math.isclose(sign_test_p(5, 0), 2 / 32)
