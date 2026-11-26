"""FAISS comparison store (bonus benchmark).

Built from the *same* rows/vectors LanceDB holds, so any metric difference is purely the
index, not the chunking or embeddings. Two index types:
  * flat  -> IndexFlatIP: exact inner product (= cosine on normalised vectors)
  * hnsw  -> IndexHNSWFlat(M=32): approximate graph index
Metadata filtering is done with an IDSelectorBatch pre-filter (FAISS has no metadata of its
own, so the filter -> id set mapping lives in Python; this is the operational cost of FAISS).
"""
from __future__ import annotations

import time

import faiss
import numpy as np

from .store import FILTERABLE, Hit


class FaissStore:
    def __init__(self, rows_df, kind: str = "flat") -> None:
        self.df = rows_df.reset_index(drop=True)
        vecs = np.stack(self.df["vector"].to_numpy()).astype("float32")
        self.dim = vecs.shape[1]
        if kind == "flat":
            self.index = faiss.IndexFlatIP(self.dim)
        elif kind == "hnsw":
            self.index = faiss.IndexHNSWFlat(self.dim, 32, faiss.METRIC_INNER_PRODUCT)
            self.index.hnsw.efSearch = 64
        else:
            raise ValueError(kind)
        self.kind = kind
        self.index.add(vecs)

    def _ids_for(self, filters: dict) -> np.ndarray:
        mask = np.ones(len(self.df), dtype=bool)
        for key, val in filters.items():
            if key not in FILTERABLE:
                raise ValueError(key)
            vals = val if isinstance(val, (list, tuple)) else [val]
            mask &= self.df[key].isin(vals).to_numpy()
        return np.nonzero(mask)[0].astype("int64")

    def search_vector(self, qvec: np.ndarray, k: int, filters: dict | None = None) -> list[Hit]:
        q = qvec.reshape(1, -1).astype("float32")
        if filters:
            ids = self._ids_for(filters)
            params = (faiss.SearchParametersHNSW(sel=faiss.IDSelectorBatch(ids)) if self.kind == "hnsw"
                      else faiss.SearchParameters(sel=faiss.IDSelectorBatch(ids)))
            scores, idx = self.index.search(q, k, params=params)
        else:
            scores, idx = self.index.search(q, k)
        hits = []
        for rank, (s, i) in enumerate(zip(scores[0], idx[0]), start=1):
            if i < 0:
                continue
            r = self.df.iloc[int(i)]
            hits.append(Hit(chunk_id=r["chunk_id"], doc_id=r["doc_id"], title=r["title"],
                            doc_type=r["doc_type"], topic=r["topic"], page=int(r["page"]) or None,
                            char_start=int(r["char_start"]), char_end=int(r["char_end"]), text=r["text"],
                            score=round(float(s), 5), rank=rank))
        return hits

    def timed_search(self, qvec, k, filters=None):
        t0 = time.perf_counter()
        hits = self.search_vector(qvec, k, filters)
        return hits, (time.perf_counter() - t0) * 1000
