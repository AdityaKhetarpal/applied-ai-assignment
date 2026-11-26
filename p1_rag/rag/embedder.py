"""Embedding model wrapper: BAAI/bge-small-en-v1.5 (384-dim, cosine via normalised vectors)."""
from __future__ import annotations

import os
from functools import lru_cache

import numpy as np


class Embedder:
    def __init__(self, model_name: str, query_instruction: str = "") -> None:
        from sentence_transformers import SentenceTransformer

        self.model_name = model_name
        self.query_instruction = query_instruction
        # EMBED_MODEL_PATH lets you load the same weights from a local folder (offline / air-gapped);
        # the *name* recorded on every row stays the official model id.
        source = os.getenv("EMBED_MODEL_PATH") or model_name
        self.model = SentenceTransformer(source, device=os.getenv("EMBED_DEVICE", "cpu"))
        self.tokenizer = self.model.tokenizer
        self.dim = int(self.model.get_sentence_embedding_dimension())
        self.max_seq_len = int(self.model.max_seq_length)

    def count_tokens(self, text: str) -> int:
        return len(self.tokenizer.encode(text, add_special_tokens=False))

    def embed_passages(self, texts: list[str], batch_size: int = 32) -> np.ndarray:
        return self.model.encode(texts, batch_size=batch_size, normalize_embeddings=True,
                                 convert_to_numpy=True, show_progress_bar=False).astype("float32")

    def embed_query(self, text: str) -> np.ndarray:
        return self.model.encode([self.query_instruction + text], normalize_embeddings=True,
                                 convert_to_numpy=True, show_progress_bar=False)[0].astype("float32")


@lru_cache(maxsize=2)
def get_embedder(model_name: str, query_instruction: str) -> Embedder:
    return Embedder(model_name, query_instruction)
