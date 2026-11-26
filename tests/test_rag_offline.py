"""Chunking + idempotent ingest + metadata filter, with a fake embedder (no model download)."""
import hashlib

import numpy as np
import pytest

from p1_rag.rag.chunking import chunk_text
from p1_rag.rag.config import get_settings
from p1_rag.rag.loaders import LoadedDoc
from p1_rag.rag.store import LanceStore, build_filter


class FakeEmbedder:
    dim = 16

    def count_tokens(self, text):
        return len(text.split())

    def _vec(self, text):
        h = hashlib.sha256(text.encode()).digest()
        v = np.frombuffer(h[:16], dtype=np.uint8).astype("float32") - 127.5
        return v / np.linalg.norm(v)

    def embed_passages(self, texts):
        return np.stack([self._vec(t) for t in texts])

    def embed_query(self, text):
        return self._vec(text)


def doc(doc_id, text, doc_type="md", topic="t"):
    return LoadedDoc(doc_id=doc_id, path=f"{doc_id}.{doc_type}", doc_type=doc_type, title=doc_id, text=text,
                     meta={"topic": topic})


TEXT = "\n\n".join(f"Paragraph {i}. " + " ".join(f"word{i}_{j}" for j in range(30)) for i in range(20))


def test_chunks_cover_text_with_overlap_and_budget():
    ch = chunk_text(TEXT, chunk_size=80, chunk_overlap=35, count=lambda s: len(s.split()))
    assert ch[0].start == 0 and ch[-1].end == len(TEXT)
    assert all(c.n_tokens <= 80 for c in ch)
    assert all(TEXT[c.start:c.end] == c.text for c in ch)
    assert any(ch[i + 1].start < ch[i].end for i in range(len(ch) - 1))      # overlap exists


def test_overlap_must_be_smaller():
    with pytest.raises(ValueError):
        chunk_text(TEXT, 50, 50, lambda s: len(s.split()))


def test_idempotent_ingest_changed_doc_and_prune(tmp_path):
    s = get_settings(lancedb_uri=str(tmp_path / "db"), chunk_size=80, chunk_overlap=20, embed_model="fake")
    store = LanceStore(s, FakeEmbedder())
    docs = [doc("a", TEXT), doc("b", TEXT.replace("word", "term"), doc_type="pdf")]
    r1 = store.ingest(docs)
    n = store.count()
    assert r1["docs_written"] == 2 and n == r1["chunks_written"] == store.distinct_chunk_ids()

    r2 = store.ingest(docs)                                 # same corpus again
    assert r2["docs_skipped_unchanged"] == 2 and r2["chunks_written"] == 0 and store.count() == n

    changed = [doc("a", TEXT + "\n\nA brand new paragraph."), docs[1]]
    r3 = store.ingest(changed)                              # one doc edited -> replaced, not appended
    assert r3["docs_written"] == 1 and r3["docs_skipped_unchanged"] == 1
    assert store.count() == store.distinct_chunk_ids()

    r4 = store.ingest([changed[0]], prune=True)             # doc b removed from corpus
    assert r4["docs_pruned"] == 1
    assert set(store.all_rows(["doc_id"])["doc_id"]) == {"a"}


def test_filter_whitelist_and_effect(tmp_path):
    assert build_filter({"doc_type": "pdf"}) == "doc_type IN ('pdf')"
    assert build_filter({"topic": ["a", "b'c"]}) == "topic IN ('a', 'b''c')"
    with pytest.raises(ValueError):
        build_filter({"text": "x"})
    s = get_settings(lancedb_uri=str(tmp_path / "db"), chunk_size=80, chunk_overlap=20, embed_model="fake")
    store = LanceStore(s, FakeEmbedder())
    store.ingest([doc("a", TEXT), doc("b", TEXT.replace("word", "term"), doc_type="pdf")])
    hits, _ = store.search("word3_4", k=5, filters={"doc_type": "pdf"})
    assert hits and all(h.doc_type == "pdf" for h in hits)
