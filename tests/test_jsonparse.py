import pytest

from common.jsonparse import coerce_score, parse_json_object


@pytest.mark.parametrize("text,expected_status", [
    ('{"a": 1}', "clean"),
    ('```json\n{"a": 1}\n```', "repaired"),
    ('Sure! Here is the verdict:\n{"a": 1}\nHope this helps.', "repaired"),
    ('{"a": 1,}', "repaired"),                       # trailing comma
    ("{'a': 1}", "repaired"),                        # single quotes
    ('{"a": True, "b": None}', "repaired"),          # python literals
    ('{a: 1}', "repaired"),                          # unquoted key
    ('{"a": 1, "b": {"c": 2', "repaired"),           # truncated by max_tokens
    ('<think>hmm {"x": 0}</think>{"a": 1}', "repaired"),
])
def test_repairs(text, expected_status):
    obj, status = parse_json_object(text)
    assert status == expected_status
    assert obj["a"] in (1, True)


def test_garbage_fails():
    obj, status = parse_json_object("I cannot evaluate this response.")
    assert obj is None and status == "failed"


@pytest.mark.parametrize("v,lo,hi,out", [("4", 1, 5, 4.0), ("4/5", 1, 5, 4.0), ("Score: 7", 1, 5, 5.0),
                                         (0, 1, 5, 1.0), ("n/a", 1, 5, None), (True, 1, 5, None)])
def test_coerce_score(v, lo, hi, out):
    assert coerce_score(v, lo, hi) == out
