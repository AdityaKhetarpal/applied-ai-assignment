"""All runtime configuration comes from environment variables (see .env.example).

Defaults are chosen and justified in p1_rag/README.md:
  * chunk size 500 tokens / overlap 75 tokens (bge tokenizer tokens; picked by the sweep in
    results/retrieval_metrics.md - best Hit@5/MRR/nDCG of the 4 settings tried)
  * top-k = 5
  * no-context threshold MIN_SCORE = 0.60 cosine (a cheap off-topic gate; near-miss questions
    are caught by the model's NO_ANSWER rule - see README)
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

P1_ROOT = Path(__file__).resolve().parents[1]

try:                                    # optional: read <repo>/.env (git-ignored)
    from dotenv import load_dotenv
    load_dotenv(P1_ROOT.parent / ".env", override=False)
except ImportError:
    pass


def _env(name: str, default: str) -> str:
    return os.getenv(name, default)


@dataclass(frozen=True)
class Settings:
    embed_model: str = field(default_factory=lambda: _env("EMBED_MODEL", "BAAI/bge-small-en-v1.5"))
    embed_dim: int = field(default_factory=lambda: int(_env("EMBED_DIM", "384")))
    # bge-*-v1.5 recommends this instruction prefix for *queries* (not passages).
    query_instruction: str = field(default_factory=lambda: _env(
        "EMBED_QUERY_INSTRUCTION", "Represent this sentence for searching relevant passages: "))
    chunk_size: int = field(default_factory=lambda: int(_env("CHUNK_SIZE", "500")))
    chunk_overlap: int = field(default_factory=lambda: int(_env("CHUNK_OVERLAP", "75")))
    top_k: int = field(default_factory=lambda: int(_env("TOP_K", "5")))
    min_score: float = field(default_factory=lambda: float(_env("MIN_SCORE", "0.60")))
    lancedb_uri: str = field(default_factory=lambda: _env("LANCEDB_URI", str(P1_ROOT / "data" / "lancedb")))
    table_name: str = field(default_factory=lambda: _env("LANCEDB_TABLE", "chunks"))
    corpus_dir: str = field(default_factory=lambda: _env("CORPUS_DIR", str(P1_ROOT / "corpus" / "files")))
    manifest_path: str = field(default_factory=lambda: _env("CORPUS_MANIFEST", str(P1_ROOT / "corpus" / "manifest.yaml")))
    query_log: str = field(default_factory=lambda: _env("QUERY_LOG", str(P1_ROOT.parent / "logs" / "rag_queries.jsonl")))
    # Generator LLM for answers (Groq, OpenAI-compatible). Judge for answer eval is separate.
    rag_model: str = field(default_factory=lambda: _env("RAG_MODEL", "qwen/qwen3.8-27b"))
    rag_max_tokens: int = field(default_factory=lambda: int(_env("RAG_MAX_TOKENS", "400")))

    @property
    def chunk_cfg(self) -> str:
        """String stored on every row; part of the idempotency key."""
        return f"{self.embed_model}|{self.chunk_size}|{self.chunk_overlap}"


def get_settings(**overrides) -> Settings:
    s = Settings()
    if overrides:
        from dataclasses import replace
        s = replace(s, **overrides)
    return s
