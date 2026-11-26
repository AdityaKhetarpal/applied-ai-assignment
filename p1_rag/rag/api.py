"""HTTP API (FastAPI).

  uvicorn rag.api:app --port 8000          (from p1_rag/)

  GET  /health
  GET  /stats
  POST /ingest  {"corpus_dir": null, "prune": false}
  POST /query   {"question": "...", "k": 5, "filters": {"doc_type": "pdf"}}
"""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .cli import load_manifest
from .loaders import iter_corpus
from .pipeline import RAGService

_svc: RAGService | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _svc
    _svc = RAGService()           # loads the embedding model + opens the LanceDB table once
    yield


app = FastAPI(title="Cost-efficient RAG (LanceDB)", lifespan=lifespan)


class QueryIn(BaseModel):
    question: str = Field(min_length=3)
    k: int | None = Field(default=None, ge=1, le=50)
    filters: dict[str, str | list[str]] | None = None


class IngestIn(BaseModel):
    corpus_dir: str | None = None
    prune: bool = False


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/stats")
def stats():
    s = _svc.s
    return {"vectors": _svc.store.count(), "embed_model": s.embed_model, "dim": _svc.embedder.dim,
            "chunk_size": s.chunk_size, "chunk_overlap": s.chunk_overlap, "top_k": s.top_k,
            "min_score": s.min_score, "llm": _svc.llm.model}


@app.post("/ingest")
def ingest(body: IngestIn):
    docs = iter_corpus(body.corpus_dir or _svc.s.corpus_dir, load_manifest(_svc.s.manifest_path))
    return _svc.store.ingest(docs, prune=body.prune)


@app.post("/query")
def query(body: QueryIn):
    try:
        res = _svc.answer(body.question, k=body.k, filters=body.filters)
    except ValueError as exc:                     # bad filter field
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return res
