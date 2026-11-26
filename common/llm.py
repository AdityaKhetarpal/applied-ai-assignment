"""Thin OpenAI-compatible chat client used by both problems (Groq by default).

What it adds on top of a plain HTTP call:
  * config from env only (no secrets in code)            -> LLM_BASE_URL, GROQ_API_KEY
  * an append-only AUDIT LOG of every live call           -> logs/llm_calls.jsonl
    (full request messages + full raw response JSON, so any verdict can be replayed)
  * REPLAY CACHE built from that same log: an identical request (same model, messages,
    params and run_tag) is served from the log instead of the API. This makes every
    number in results/ reproducible offline and protects the free-tier quota.
    Set LLM_CACHE=off to force live calls; change run_tag to deliberately re-sample
    (used for the test-retest experiment).
  * token / call accounting per role (generator, judge, ...)  -> UsageLedger
  * rate-limit handling: reads Groq's x-ratelimit-* headers, waits on 429 / TPM,
    and fails fast with a clear message when the *daily* token budget is gone.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LOG = REPO_ROOT / "logs" / "llm_calls.jsonl"


def _load_dotenv() -> None:
    """Load a local .env if python-dotenv is installed (never required)."""
    try:
        from dotenv import load_dotenv
        load_dotenv(REPO_ROOT / ".env", override=False)
    except ImportError:
        pass


_load_dotenv()


class DailyBudgetExhausted(RuntimeError):
    """Raised when the provider says the per-day token/request budget is used up."""


def _parse_duration(s: str | None) -> float:
    """Groq reset headers look like '2.415s', '2m52.8s', '1h3m'. Return seconds."""
    if not s:
        return 0.0
    total = 0.0
    for num, unit in re.findall(r"([\d.]+)(ms|h|m|s)", s):
        v = float(num)
        total += {"h": 3600, "m": 60, "s": 1, "ms": 0.001}[unit] * v
    return total


@dataclass
class LLMResult:
    text: str
    model: str
    usage: dict
    latency_ms: float
    cached: bool
    call_id: str
    reasoning: str = ""
    raw: dict = field(default_factory=dict)

    @property
    def prompt_tokens(self) -> int:
        return int(self.usage.get("prompt_tokens", 0))

    @property
    def completion_tokens(self) -> int:
        return int(self.usage.get("completion_tokens", 0))


class UsageLedger:
    """Process-wide counter of calls and tokens, split by role and model."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.rows: dict[tuple[str, str], dict[str, int]] = {}

    def add(self, role: str, model: str, usage: dict, cached: bool) -> None:
        with self._lock:
            r = self.rows.setdefault((role, model), {
                "live_calls": 0, "cached_calls": 0,
                "prompt_tokens": 0, "completion_tokens": 0,
                "cached_prompt_tokens": 0, "cached_completion_tokens": 0,
            })
            if cached:
                r["cached_calls"] += 1
                r["cached_prompt_tokens"] += int(usage.get("prompt_tokens", 0))
                r["cached_completion_tokens"] += int(usage.get("completion_tokens", 0))
            else:
                r["live_calls"] += 1
                r["prompt_tokens"] += int(usage.get("prompt_tokens", 0))
                r["completion_tokens"] += int(usage.get("completion_tokens", 0))

    def summary(self) -> list[dict]:
        out = []
        for (role, model), r in sorted(self.rows.items()):
            total_calls = r["live_calls"] + r["cached_calls"]
            out.append({"role": role, "model": model, "total_calls": total_calls,
                        "total_tokens_all_calls": r["prompt_tokens"] + r["completion_tokens"]
                        + r["cached_prompt_tokens"] + r["cached_completion_tokens"], **r})
        return out


LEDGER = UsageLedger()


class _CallLog:
    """Append-only JSONL audit log that doubles as the replay cache."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._index: dict[str, dict] | None = None

    def _load(self) -> dict[str, dict]:
        if self._index is None:
            self._index = {}
            if self.path.exists():
                with self.path.open(encoding="utf-8") as fh:
                    for line in fh:
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            rec = json.loads(line)
                        except json.JSONDecodeError:
                            continue
                        if rec.get("ok"):
                            self._index[rec["cache_key"]] = rec
        return self._index

    def get(self, key: str) -> dict | None:
        return self._load().get(key)

    def append(self, rec: dict) -> None:
        with self._lock:
            with self.path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
            if rec.get("ok"):
                self._load()[rec["cache_key"]] = rec


_LOGS: dict[Path, _CallLog] = {}


def _get_log(path: Path) -> _CallLog:
    if path not in _LOGS:
        _LOGS[path] = _CallLog(path)
    return _LOGS[path]


class LLMClient:
    """One configured model in one role (e.g. role='judge', model='openai/gpt-oss-120b')."""

    def __init__(
        self,
        model: str,
        role: str,
        temperature: float = 0.0,
        max_tokens: int = 800,
        reasoning_effort: str | None = None,
        json_mode: bool = False,
        base_url: str | None = None,
        api_key: str | None = None,
        log_path: Path | None = None,
        cache: bool | None = None,
        timeout_s: float = 120.0,
    ) -> None:
        self.model = model
        self.role = role
        self.temperature = temperature
        self.max_tokens = max_tokens
        self.reasoning_effort = reasoning_effort
        self.json_mode = json_mode
        self.base_url = (base_url or os.getenv("LLM_BASE_URL", "https://api.groq.com/openai/v1")).rstrip("/")
        self._api_key = api_key or os.getenv("GROQ_API_KEY", "")
        self.log = _get_log(Path(log_path or os.getenv("LLM_LOG_PATH", DEFAULT_LOG)))
        self.cache = cache if cache is not None else os.getenv("LLM_CACHE", "on").lower() != "off"
        self.timeout_s = timeout_s
        self.max_wait_s = float(os.getenv("LLM_MAX_WAIT_S", "90"))
        self._http: httpx.Client | None = None

    # ------------------------------------------------------------------ helpers
    def _payload(self, messages: list[dict], **over: Any) -> dict:
        p: dict[str, Any] = {
            "model": self.model,
            "messages": messages,
            "temperature": over.get("temperature", self.temperature),
            "max_tokens": over.get("max_tokens", self.max_tokens),
        }
        effort = over.get("reasoning_effort", self.reasoning_effort)
        if effort and "gpt-oss" in self.model:
            p["reasoning_effort"] = effort
        if over.get("json_mode", self.json_mode):
            p["response_format"] = {"type": "json_object"}
        return p

    @staticmethod
    def cache_key(payload: dict, run_tag: str) -> str:
        blob = json.dumps({"payload": payload, "run_tag": run_tag}, sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(blob.encode("utf-8")).hexdigest()

    def _client(self) -> httpx.Client:
        if self._http is None:
            if not self._api_key:
                raise RuntimeError(
                    "GROQ_API_KEY is not set and this request is not in the replay log. "
                    "Export GROQ_API_KEY (see .env.example) or run with the committed logs.")
            self._http = httpx.Client(
                timeout=self.timeout_s,
                headers={"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"},
            )
        return self._http

    # --------------------------------------------------------------------- main
    def chat(self, messages: list[dict], run_tag: str = "default", meta: dict | None = None,
             **overrides: Any) -> LLMResult:
        payload = self._payload(messages, **overrides)
        key = self.cache_key(payload, run_tag)

        if self.cache:
            hit = self.log.get(key)
            if hit is not None:
                LEDGER.add(self.role, self.model, hit["usage"], cached=True)
                return LLMResult(text=hit["text"], model=self.model, usage=hit["usage"],
                                 latency_ms=hit["latency_ms"], cached=True, call_id=hit["call_id"],
                                 reasoning=hit.get("reasoning", ""), raw=hit.get("raw_response", {}))

        attempt = 0
        while True:
            attempt += 1
            t0 = time.perf_counter()
            try:
                resp = self._client().post(f"{self.base_url}/chat/completions", json=payload)
            except httpx.TransportError as exc:
                if attempt >= 4:
                    raise
                time.sleep(2 ** attempt)
                continue
            latency_ms = (time.perf_counter() - t0) * 1000

            if resp.status_code == 429:
                body = resp.text
                wait = float(resp.headers.get("retry-after", "0") or 0)
                wait = max(wait, _parse_duration(_first_match(r"try again in ([\dhms.]+)", body)))
                if "per day" in body or "(TPD)" in body or "(RPD)" in body:
                    if wait > self.max_wait_s:
                        raise DailyBudgetExhausted(f"{self.model}: daily limit reached. {body[:300]}")
                if attempt >= 8:
                    raise RuntimeError(f"429 after {attempt} attempts: {body[:300]}")
                time.sleep(min(max(wait, 2.0), self.max_wait_s) + 0.5)
                continue
            if resp.status_code >= 500:
                if attempt >= 4:
                    resp.raise_for_status()
                time.sleep(2 ** attempt)
                continue
            if resp.status_code >= 400:
                # Log the failed call too (auditable), then raise.
                self.log.append({"ok": False, "ts": time.time(), "role": self.role, "model": self.model,
                                 "cache_key": key, "run_tag": run_tag, "request": payload,
                                 "status": resp.status_code, "error": resp.text[:2000], "meta": meta or {}})
                raise RuntimeError(f"LLM HTTP {resp.status_code}: {resp.text[:500]}")
            break

        data = resp.json()
        msg = data["choices"][0]["message"]
        text = msg.get("content") or ""
        reasoning = msg.get("reasoning") or ""
        usage = data.get("usage", {})
        call_id = str(uuid.uuid4())
        self.log.append({
            "ok": True, "call_id": call_id, "ts": time.time(), "role": self.role, "model": self.model,
            "cache_key": key, "run_tag": run_tag, "meta": meta or {}, "request": payload,
            "raw_response": data, "text": text, "reasoning": reasoning,
            "usage": usage, "latency_ms": round(latency_ms, 1),
        })
        LEDGER.add(self.role, self.model, usage, cached=False)
        self._respect_tpm(resp.headers)
        return LLMResult(text=text, model=self.model, usage=usage, latency_ms=latency_ms,
                         cached=False, call_id=call_id, reasoning=reasoning, raw=data)

    def _respect_tpm(self, headers: httpx.Headers) -> None:
        """Pre-emptively pause when the per-minute token window is nearly spent."""
        try:
            remaining = int(headers.get("x-ratelimit-remaining-tokens", "100000"))
        except ValueError:
            return
        if remaining < int(os.getenv("LLM_TPM_HEADROOM", "2500")):
            time.sleep(min(_parse_duration(headers.get("x-ratelimit-reset-tokens")) + 0.5, 65))


def _first_match(pattern: str, text: str) -> str | None:
    m = re.search(pattern, text)
    return m.group(1) if m else None


def client_from_env(prefix: str, role: str, default_model: str, **defaults: Any) -> LLMClient:
    """Build a client from <PREFIX>_MODEL / _TEMPERATURE / _MAX_TOKENS / _REASONING_EFFORT env vars.

    This is how generator and judge are configured *independently*:
        GEN_MODEL=qwen/qwen3.8-27b   JUDGE_MODEL=openai/gpt-oss-120b
    """
    env = lambda k, d=None: os.getenv(f"{prefix}_{k}", d)  # noqa: E731
    return LLMClient(
        model=env("MODEL", default_model),
        role=role,
        temperature=float(env("TEMPERATURE", defaults.get("temperature", 0.0))),
        max_tokens=int(env("MAX_TOKENS", defaults.get("max_tokens", 800))),
        reasoning_effort=env("REASONING_EFFORT", defaults.get("reasoning_effort")),
        json_mode=str(env("JSON_MODE", defaults.get("json_mode", False))).lower() in ("1", "true", "yes"),
    )
