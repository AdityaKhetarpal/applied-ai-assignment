"""Load and validate a test suite (YAML or JSON).

Case schema (matches the assignment):
  id               str   (required, unique)
  input            str   (required)  the user request
  system_prompt    str   (optional)  system prompt given to the generator
  model_output     str   (optional)  if present it is judged as-is; if absent the generator fills it
  expected_output  str   (optional)  reference answer -> enables reference-based judging
  criteria         dict  (optional)  {notes: str, focus: [criterion names]}
  label            dict  (optional, validation sets only) {gold_pass: bool, probe_type: str}
"""
from __future__ import annotations

import json
from pathlib import Path

import yaml

from .rubric import CRITERIA


class SuiteError(ValueError):
    pass


def load_suite(path: str | Path) -> dict:
    p = Path(path)
    text = p.read_text(encoding="utf-8")
    data = json.loads(text) if p.suffix == ".json" else yaml.safe_load(text)
    if isinstance(data, list):
        data = {"name": p.stem, "cases": data}
    # Optional inheritance: `base_suite` + per-case `base_case` copy the request fields
    # (input, system_prompt, expected_output, criteria) from another suite.
    if data.get("base_suite"):
        base = {c["id"]: c for c in load_suite(p.parent / data["base_suite"])["cases"]}
        merged = []
        for c in data.get("cases") or []:
            if c.get("base_case"):
                if c["base_case"] not in base:
                    raise SuiteError(f"case {c.get('id')}: unknown base_case {c['base_case']}")
                src = base[c["base_case"]]
                c = {k: src[k] for k in ("input", "system_prompt", "expected_output", "criteria", "category")
                     if k in src} | c
            merged.append(c)
        data["cases"] = merged
    cases = data.get("cases")
    if not isinstance(cases, list) or not cases:
        raise SuiteError(f"{p}: 'cases' must be a non-empty list")
    seen = set()
    for i, c in enumerate(cases):
        if not isinstance(c, dict):
            raise SuiteError(f"case #{i} is not a mapping")
        for key in ("id", "input"):
            if not c.get(key):
                raise SuiteError(f"case #{i} missing required field '{key}'")
        if c["id"] in seen:
            raise SuiteError(f"duplicate case id {c['id']}")
        seen.add(c["id"])
        focus = (c.get("criteria") or {}).get("focus", [])
        bad = [f for f in focus if f not in CRITERIA]
        if bad:
            raise SuiteError(f"case {c['id']}: unknown criteria {bad}")
    data.setdefault("name", p.stem)
    return data
