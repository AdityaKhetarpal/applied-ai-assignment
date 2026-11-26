"""Generator side: fills model_output for each case under a generator config (v1 / v2)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from common.llm import LLMClient  # noqa: E402

from .prompts import generator_messages  # noqa: E402


def generate(client: LLMClient, cases: list[dict], config: str) -> dict[str, dict]:
    """Returns {case_id: {"output": str, "tokens": int, "call_id": str, "words": int}}."""
    outs = {}
    for c in cases:
        res = client.chat(generator_messages(c, config), meta={"component": "p2_generate", "gen_config": config,
                                                               "case_id": c["id"]})
        text = res.text.strip()
        outs[c["id"]] = {"output": text, "tokens": res.prompt_tokens + res.completion_tokens,
                         "call_id": res.call_id, "words": len(text.split())}
    return outs
