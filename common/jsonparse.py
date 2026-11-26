"""Robust extraction of a JSON object from an LLM reply.

LLM judges return almost-JSON surprisingly often: wrapped in ```json fences, preceded
by prose, with trailing commas, single quotes, Python literals (True/None), smart
quotes or // comments. `parse_json_object` walks a ladder of increasingly aggressive
repairs and reports which rung succeeded, so the pipeline can log a parse_status of
  clean     -> json.loads worked on the raw text
  repaired  -> worked after extraction / textual repair
  failed    -> nothing worked (caller may re-ask the model, then fall back)
"""
from __future__ import annotations

import json
import re
from typing import Any

_FENCE = re.compile(r"```(?:json|JSON)?\s*(.*?)```", re.S)
_THINK = re.compile(r"<think>.*?</think>", re.S)


def _balanced_objects(text: str) -> list[str]:
    """Return every top-level {...} substring, respecting quoted strings."""
    out, depth, start, in_str, esc, quote = [], 0, -1, False, False, ""
    for i, ch in enumerate(text):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == quote:
                in_str = False
            continue
        if ch in ('"', "'") and depth > 0:
            in_str, quote = True, ch
        elif ch == "{":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "}" and depth > 0:
            depth -= 1
            if depth == 0 and start >= 0:
                out.append(text[start:i + 1])
    if depth > 0 and start >= 0:          # truncated reply: keep the unterminated tail
        out.append(text[start:])
    return out


def _repair(s: str) -> str:
    s = s.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    s = re.sub(r"//[^\n\"]*$", "", s, flags=re.M)              # // comments at line end
    s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)                # /* block comments */
    s = re.sub(r",\s*([}\]])", r"\1", s)                       # trailing commas
    s = re.sub(r"\bTrue\b", "true", s)
    s = re.sub(r"\bFalse\b", "false", s)
    s = re.sub(r"\bNone\b", "null", s)
    s = re.sub(r"([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)", r'\1"\2"\3', s)  # unquoted keys
    if '"' not in s and "'" in s:                              # all single-quoted JSON
        s = s.replace("'", '"')
    return s


def _close_truncated(s: str) -> str:
    """Best effort for a reply cut off by max_tokens: close open strings/brackets."""
    stack, in_str, esc = [], False, False
    for ch in s:
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch in "{[":
            stack.append("}" if ch == "{" else "]")
        elif ch in "}]" and stack:
            stack.pop()
    tail = '"' if in_str else ""
    s2 = re.sub(r",\s*$", "", s + tail)
    return s2 + "".join(reversed(stack))


def parse_json_object(text: str) -> tuple[dict[str, Any] | None, str]:
    """Return (obj, status). status in {'clean', 'repaired', 'failed'}."""
    if text is None:
        return None, "failed"
    raw = text.strip()
    try:
        obj = json.loads(raw)
        if isinstance(obj, dict):
            return obj, "clean"
    except json.JSONDecodeError:
        pass

    body = _THINK.sub("", raw)
    candidates: list[str] = [m.strip() for m in _FENCE.findall(body)]
    candidates += _balanced_objects(body)
    for cand in candidates:
        for variant in (cand, _repair(cand), _close_truncated(_repair(cand))):
            try:
                obj = json.loads(variant)
            except json.JSONDecodeError:
                continue
            if isinstance(obj, dict):
                return obj, "repaired"
    return None, "failed"


def coerce_score(value: Any, lo: float, hi: float) -> float | None:
    """'4', 4.0, '4/5', 'Score: 4' -> 4.0 clamped to [lo, hi]; junk -> None."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        v = float(value)
    else:
        m = re.search(r"-?\d+(?:\.\d+)?", str(value))
        if not m:
            return None
        v = float(m.group(0))
    return max(lo, min(hi, v))
