"""LanceDB-backed vector store: idempotent ingest + filtered top-k search.

Idempotency (no duplicate vectors on re-ingest)
  * chunk_id = sha256(doc_id | chunk_cfg | chunk_index | sha256(chunk_text)) -> deterministic
  * each row carries doc_hash (sha256 of the extracted document text) and chunk_cfg
    (embed model | chunk size | overlap)
  * on ingest, a document whose (doc_hash, chunk_cfg) already matches what is stored is
    SKIPPED (not even re-embedded); a changed document has its old rows deleted and its
    new rows written with merge_insert on chunk_id (upsert, never append-blindly)
  * --prune removes rows for documents that disappeared from the corpus folder
"""
from __future__ import annotations

import hashlib
import time
from dataclasses import dataclass

import numpy as np
import pyarrow as pa

from .chunking import chunk_text
from .config import Settings
from .embedder import Embedder
from .loaders import LoadedDoc

FILTERABLE = {"doc_id", "doc_type", "topic"}          # whitelisted metadata filter fields


def _schema(dim: int) -> pa.Schema:
    return pa.schema([
        pa.field("chunk_id", pa.string()),
        pa.field("doc_id", pa.string()),
        pa.field("title", pa.string()),
        pa.field("doc_type", pa.string()),
        pa.field("topic", pa.string()),
        pa.field("source_url", pa.string()),
        pa.field("chunk_index", pa.int32()),
        pa.field("char_start", pa.int32()),
        pa.field("char_end", pa.int32()),
        pa.field("page", pa.int32()),
        pa.field("n_tokens", pa.int32()),
        pa.field("text", pa.string()),
        pa.field("doc_hash", pa.string()),
        pa.field("chunk_cfg", pa.string()),
        pa.field("vector", pa.list_(pa.float32(), dim)),
    ])


def make_chunk_id(doc_id: str, chunk_cfg: str, index: int, text: str) -> str:
    h = hashlib.sha256(text.encode("utf-8")).hexdigest()
    return hashlib.sha256(f"{doc_id}|{chunk_cfg}|{index}|{h}".encode()).hexdigest()[:32]


def build_filter(filters: dict | None) -> str | None:
    """{'doc_type': 'pdf', 'topic': ['llm','retrieval']} -> SQL WHERE (whitelisted + escaped)."""
    if not filters:
        return None
    clauses = []
    for key, val in filters.items():
        if key not in FILTERABLE:
            raise ValueError(f"cannot filter on '{key}'; allowed: {sorted(FILTERABLE)}")
        vals = val if isinstance(val, (list, tuple)) else [val]
        quoted = ", ".join("'" + str(v).replace("'", "''") + "'" for v in vals)
        clauses.append(f"{key} IN ({quoted})")
    return " AND ".join(clauses)


@dataclass
class Hit:
    chunk_id: str
    doc_id: str
    title: str
    doc_type: str
    topic: str
    page: int | None
    char_start: int
    char_end: int
    text: str
    score: float           # cosine similarity in [-1, 1]
    rank: int

    def as_dict(self) -> dict:
        return {k: getattr(self, k) for k in self.__dataclass_fields__}


class LanceStore:
    def __init__(self, settings: Settings, embedder: Embedder, table_name: str | None = None) -> None:
        import lancedb

        self.s = settings
        self.embedder = embedder
        self.db = lancedb.connect(settings.lancedb_uri)
        self.table_name = table_name or settings.table_name
        listing = self.db.list_tables() if hasattr(self.db, "list_tables") else self.db.table_names()
        names = list(getattr(listing, "tables", listing))
        if self.table_name in names:
            self.table = self.db.open_table(self.table_name)
        else:
            self.table = self.db.create_table(self.table_name, schema=_schema(embedder.dim))

    # ------------------------------------------------------------------ ingest
    def count(self) -> int:
        return int(self.table.count_rows())

    def _stored_state(self) -> dict[str, tuple[str, str, int]]:
        """doc_id -> (doc_hash, chunk_cfg, n_rows) for what is currently stored."""
        if self.count() == 0:
            return {}
        df = self.table.to_arrow().select(["doc_id", "doc_hash", "chunk_cfg"]).to_pandas()
        out = {}
        for doc_id, g in df.groupby("doc_id"):
            out[doc_id] = (g["doc_hash"].iloc[0], g["chunk_cfg"].iloc[0], len(g))
        return out

    def ingest(self, docs: list[LoadedDoc], prune: bool = False) -> dict:
        t0 = time.perf_counter()
        cfg = self.s.chunk_cfg
        stored = self._stored_state()
        report = {"docs_seen": len(docs), "docs_skipped_unchanged": 0, "docs_written": 0,
                  "chunks_written": 0, "chunks_deleted": 0, "docs_pruned": 0}
        for doc in docs:
            prev = stored.get(doc.doc_id)
            if prev and prev[0] == doc.content_hash and prev[1] == cfg:
                report["docs_skipped_unchanged"] += 1
                continue
            if prev:                                     # changed doc or new chunking config
                self.table.delete(f"doc_id = '{doc.doc_id}'")
                report["chunks_deleted"] += prev[2]
            rows = self._rows_for(doc, cfg)
            if rows:
                tbl = pa.Table.from_pylist(rows, schema=_schema(self.embedder.dim))
                (self.table.merge_insert("chunk_id")
                 .when_matched_update_all()
                 .when_not_matched_insert_all()
                 .execute(tbl))
            report["docs_written"] += 1
            report["chunks_written"] += len(rows)
        if prune:
            present = {d.doc_id for d in docs}
            for doc_id, (_, _, n) in stored.items():
                if doc_id not in present:
                    self.table.delete(f"doc_id = '{doc_id}'")
                    report["chunks_deleted"] += n
                    report["docs_pruned"] += 1
        report["total_vectors"] = self.count()
        report["distinct_chunk_ids"] = self.distinct_chunk_ids()
        report["seconds"] = round(time.perf_counter() - t0, 2)
        report["chunk_cfg"] = cfg
        return report

    def _rows_for(self, doc: LoadedDoc, cfg: str) -> list[dict]:
        chunks = chunk_text(doc.text, self.s.chunk_size, self.s.chunk_overlap, self.embedder.count_tokens)
        if not chunks:
            return []
        vecs = self.embedder.embed_passages([c.text for c in chunks])
        rows = []
        for c, v in zip(chunks, vecs):
            rows.append({
                "chunk_id": make_chunk_id(doc.doc_id, cfg, c.index, c.text),
                "doc_id": doc.doc_id, "title": doc.title, "doc_type": doc.doc_type,
                "topic": doc.meta.get("topic", "unknown"), "source_url": doc.meta.get("source_url", ""),
                "chunk_index": c.index, "char_start": c.start, "char_end": c.end,
                "page": doc.page_of(c.start) or 0, "n_tokens": c.n_tokens, "text": c.text,
                "doc_hash": doc.content_hash, "chunk_cfg": cfg, "vector": v.tolist(),
            })
        return rows

    def distinct_chunk_ids(self) -> int:
        if self.count() == 0:
            return 0
        ids = self.table.to_arrow().column("chunk_id").to_pylist()
        return len(set(ids))

    def all_rows(self, columns: list[str] | None = None):
        tbl = self.table.to_arrow()
        return (tbl.select(columns) if columns else tbl).to_pandas()

    # ------------------------------------------------------------------ search
    def search_vector(self, qvec: np.ndarray, k: int, filters: dict | None = None) -> list[Hit]:
        q = self.table.search(qvec.tolist()).metric("cosine").limit(k)
        where = build_filter(filters)
        if where:
            q = q.where(where, prefilter=True)
        rows = q.select(["chunk_id", "doc_id", "title", "doc_type", "topic", "page",
                         "char_start", "char_end", "text", "_distance"]).to_list()
        hits = []
        for rank, r in enumerate(rows, start=1):
            hits.append(Hit(chunk_id=r["chunk_id"], doc_id=r["doc_id"], title=r["title"],
                            doc_type=r["doc_type"], topic=r["topic"], page=r["page"] or None,
                            char_start=r["char_start"], char_end=r["char_end"], text=r["text"],
                            score=round(1.0 - float(r["_distance"]), 5), rank=rank))
        return hits

    def search(self, question: str, k: int, filters: dict | None = None) -> tuple[list[Hit], dict]:
        t0 = time.perf_counter()
        qvec = self.embedder.embed_query(question)
        t1 = time.perf_counter()
        hits = self.search_vector(qvec, k, filters)
        t2 = time.perf_counter()
        return hits, {"embed_ms": (t1 - t0) * 1000, "retrieve_ms": (t2 - t1) * 1000}
