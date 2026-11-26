"""Synthetic scale benchmark: LanceDB search latency at 100K / 1M vectors (384-d).

The real corpus has only a few hundred chunks, which says little about latency at the scales
in the cost table. This script fills a LanceDB table with N synthetic unit vectors that have
topic structure like real embeddings (a mixture of 2,000 Gaussian clusters on the sphere),
then measures p50/p95 query latency for:
  * flat (exact) scan
  * IVF_PQ index (num_partitions = sqrt(N), 48 sub-vectors) at several nprobes / refine_factor values
and recall@10 of IVF_PQ against the exact result. Queries are perturbed copies of stored
vectors (a question near some passage). Purely uniform random vectors were tried first and
are reported separately: they have no structure, so ANN recall there is not meaningful.

Run from p1_rag/:  python -m eval.scale_bench --sizes 100000 1000000 --queries 100
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import time
from pathlib import Path

import numpy as np
import pyarrow as pa

from .metrics import percentile

P1 = Path(__file__).resolve().parents[1]
DIM = 384


N_CLUSTERS = 2000
SPREAD = 0.6          # within-cluster noise relative to the unit-norm centre


def _norm(x):
    return (x / np.linalg.norm(x, axis=1, keepdims=True)).astype(np.float32)


CENTRES = _norm(np.random.default_rng(42).standard_normal((N_CLUSTERS, DIM)))


def unit(rng, n):
    """Clustered unit vectors: centre + isotropic noise, renormalised."""
    c = CENTRES[rng.integers(0, N_CLUSTERS, n)]
    noise = rng.standard_normal((n, DIM)).astype(np.float32) * (SPREAD / np.sqrt(DIM))
    return _norm(c + noise)


def bench(n: int, n_queries: int, uri: Path) -> dict:
    import lancedb
    rng = np.random.default_rng(0)
    if uri.exists():
        shutil.rmtree(uri)
    db = lancedb.connect(str(uri))
    schema = pa.schema([pa.field("id", pa.int64()), pa.field("doc_type", pa.string()),
                        pa.field("vector", pa.list_(pa.float32(), DIM))])
    tbl = db.create_table("bench", schema=schema)
    t0 = time.perf_counter()
    batch = 100_000
    for start in range(0, n, batch):
        m = min(batch, n - start)
        v = unit(rng, m)
        tbl.add(pa.Table.from_arrays([pa.array(np.arange(start, start + m)),
                                      pa.array(np.where(np.arange(m) % 3 == 0, "pdf", "md")),
                                      pa.FixedSizeListArray.from_arrays(pa.array(v.reshape(-1)), DIM)], schema=schema))
    load_s = time.perf_counter() - t0
    # queries: perturbed copies of the first vectors generated (same seed stream)
    base = unit(np.random.default_rng(0), min(n, 100_000))[:n_queries]
    queries = _norm(base + np.random.default_rng(1).standard_normal(base.shape).astype(np.float32) * (0.3 / np.sqrt(DIM)))

    def run(**kw):
        lat, res = [], []
        for q in queries:
            t = time.perf_counter()
            qq = tbl.search(q).metric("cosine").limit(10)
            if kw.get("nprobes"):
                qq = qq.nprobes(kw["nprobes"]).refine_factor(kw["refine"])
            r = qq.select(["id"]).to_list()
            lat.append((time.perf_counter() - t) * 1000)
            res.append([x["id"] for x in r])
        return lat, res

    run()                                                      # warm-up
    flat_lat, flat_res = run()
    parts = int(math.sqrt(n))
    t0 = time.perf_counter()
    tbl.create_index(metric="cosine", index_type="IVF_PQ", num_partitions=parts, num_sub_vectors=48, vector_column_name="vector")
    index_s = time.perf_counter() - t0
    sweep = []
    for nprobes, refine in ((10, 10), (20, 10), (50, 10), (20, 50)):
        run(nprobes=nprobes, refine=refine)
        ivf_lat, ivf_res = run(nprobes=nprobes, refine=refine)
        recall = float(np.mean([len(set(a) & set(b)) / 10 for a, b in zip(flat_res, ivf_res)]))
        sweep.append({"nprobes": nprobes, "refine_factor": refine, "p50_ms": round(percentile(ivf_lat, .5), 2),
                      "p95_ms": round(percentile(ivf_lat, .95), 2), "recall@10_vs_exact": round(recall, 3)})
    size_mb = sum(f.stat().st_size for f in uri.rglob("*") if f.is_file()) / 1e6
    shutil.rmtree(uri)
    return {"vectors": n, "load_s": round(load_s, 1), "index_build_s": round(index_s, 1), "disk_mb": round(size_mb, 1),
            "flat_p50_ms": round(percentile(flat_lat, .5), 2), "flat_p95_ms": round(percentile(flat_lat, .95), 2),
            "ivfpq": sweep, "ivfpq_params": {"num_partitions": parts, "num_sub_vectors": 48}}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sizes", nargs="+", type=int, default=[100_000, 1_000_000])
    ap.add_argument("--queries", type=int, default=100)
    args = ap.parse_args()
    import os
    import platform
    rows = []
    for n in args.sizes:
        r = bench(n, args.queries, P1 / "data" / f"scale_{n}")
        print(r, flush=True)
        rows.append(r)
    out = {"dim": DIM, "queries": args.queries, "hardware": f"{os.cpu_count()} vCPU {platform.machine()} (CPU only)",
           "data": f"{N_CLUSTERS} Gaussian clusters on the unit sphere, noise {SPREAD}; queries = perturbed stored vectors",
           "rows": rows,
           "uniform_random_note": ("first attempt with uniform random vectors (no structure), 100K: flat p50 167.5 ms, "
                                   "IVF_PQ nprobes=20 p50 7.9 ms but recall@10 0.166 - uniform data has no neighbourhoods, "
                                   "so it was replaced by clustered data")}
    (P1 / "results" / "scale_benchmark.json").write_text(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
