"""Monthly cost: self-hosted LanceDB vs managed Pinecone at 100K / 1M / 10M vectors.

Every assumption is a named constant below and is written into results/cost_comparison.json.
Per-record sizes are MEASURED from our own LanceDB table (mean chunk text + metadata bytes),
not guessed. Prices were checked on 2026-11-25 (sources in ASSUMPTIONS["sources"]).

Run from p1_rag/:  python -m eval.cost_model [--queries-per-month 100000]
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

P1 = Path(__file__).resolve().parents[1]
HOURS_PER_MONTH = 730

ASSUMPTIONS = {
    "region": "AWS us-east-1, on-demand, no reserved/savings-plan discount",
    "embedding_dim": 384,
    "bytes_per_dim": 4,                      # float32
    "id_bytes": 32,
    "queries_per_month": 100_000,           # 'large but lightly queried' (~2.3 queries/min average)
    "monthly_churn_fraction": 0.10,         # share of records re-upserted per month
    # ---- self-hosted LanceDB (embedded in the API process, data on EBS gp3) ----
    "lancedb_instance_by_scale": {          # (instance, $/hour) - sized for RAM headroom over IVF_PQ codes + cache
        100_000: ("t4g.medium (2 vCPU, 4 GiB)", 0.0336),
        1_000_000: ("r7g.medium (1 vCPU, 8 GiB)", 0.0536),
        10_000_000: ("r7g.large (2 vCPU, 16 GiB)", 0.1071),
    },
    "ebs_gp3_per_gb_month": 0.08,
    "ebs_provision_factor": 2.0,            # provision 2x data size for index files, versions, compaction
    "ebs_min_gb": 20,
    "s3_backup_per_gb_month": 0.023,        # one S3 Standard copy of the dataset as backup
    # ---- managed: Pinecone serverless, Standard plan ----
    "pinecone_storage_per_gb_month": 0.33,
    "pinecone_read_unit_per_million": 16.0,
    "pinecone_write_unit_per_million": 4.0,
    "pinecone_min_ru_per_query": 0.25,      # 1 RU per GB of namespace, min 0.25
    "pinecone_standard_monthly_minimum": 50.0,
    # ---- managed, legacy always-on pods (the 'bill scales with pods' case from the brief) ----
    "pinecone_pod_p1x1_per_hour": 0.111,
    "pinecone_p1_capacity_768d": 1_000_000,  # vectors per p1.x1 pod at 768-d (Pinecone docs)
    "sources": {
        "pinecone_serverless_rates": "https://www.pinecone.io/pricing/ ($0.33/GB/mo storage; Standard $16/M RU, $4/M WU, $50/mo minimum)",
        "pinecone_metering": "https://docs.pinecone.io/guides/manage-cost/understanding-cost (1 RU per GB namespace, min 0.25; 1 WU per KB upserted)",
        "pinecone_pods": "https://www.pinecone.io/pricing/pods/ (p1.x1 $0.111/h; ~1M 768-d vectors per pod; pods closed to new customers since Aug 2025)",
        "aws_ec2": "on-demand us-east-1: t4g.medium $0.0336/h, r7g.medium $0.0536/h, r7g.large $0.1071/h",
        "aws_ebs_s3": "EBS gp3 $0.08/GB-month; S3 Standard $0.023/GB-month (us-east-1)",
    },
}


def measured_record_bytes() -> dict:
    """Mean text + metadata bytes per chunk from the LanceDB table built by ingest."""
    try:
        from rag.config import get_settings
        from rag.embedder import get_embedder
        from rag.store import LanceStore
        s = get_settings()
        df = LanceStore(s, get_embedder(s.embed_model, s.query_instruction)).all_rows(
            ["text", "doc_id", "title", "doc_type", "topic", "source_url"])
        text_b = float(df["text"].str.encode("utf-8").str.len().mean())
        meta_b = float(sum(df[c].str.encode("utf-8").str.len().mean() for c in ("doc_id", "title", "doc_type", "topic", "source_url"))
                       + 6 * 4)                               # 6 int32 fields
        return {"text_bytes": round(text_b), "metadata_bytes": round(meta_b), "source": f"measured on {len(df)} chunks"}
    except Exception as exc:                                  # table not built: fall back, and say so
        return {"text_bytes": 2000, "metadata_bytes": 300, "source": f"fallback assumption ({exc.__class__.__name__})"}


def costs(n: int, rec: dict, a: dict) -> dict:
    vec_b = a["embedding_dim"] * a["bytes_per_dim"]
    record_b = a["id_bytes"] + rec["metadata_bytes"] + rec["text_bytes"] + vec_b
    data_gb = n * record_b / 1e9
    q = a["queries_per_month"]

    # --- self-hosted LanceDB ---
    inst, hourly = a["lancedb_instance_by_scale"][n]
    compute = hourly * HOURS_PER_MONTH
    ebs_gb = max(a["ebs_min_gb"], math.ceil(data_gb * a["ebs_provision_factor"]))
    ebs = ebs_gb * a["ebs_gp3_per_gb_month"]
    backup = data_gb * a["s3_backup_per_gb_month"]
    lance_total = compute + ebs + backup

    # --- Pinecone serverless (text stored as metadata, as in a typical RAG setup) ---
    storage = data_gb * a["pinecone_storage_per_gb_month"]
    ru = q * max(a["pinecone_min_ru_per_query"], data_gb)
    reads = ru / 1e6 * a["pinecone_read_unit_per_million"]
    wu = a["monthly_churn_fraction"] * n * math.ceil(record_b / 1000)
    writes = wu / 1e6 * a["pinecone_write_unit_per_million"]
    usage = storage + reads + writes
    serverless = max(a["pinecone_standard_monthly_minimum"], usage)

    # --- Pinecone pods (legacy): capacity assumed to scale inversely with dimension ---
    cap = a["pinecone_p1_capacity_768d"] * 768 / a["embedding_dim"]
    pods = math.ceil(n / cap)
    pod_cost = pods * a["pinecone_pod_p1x1_per_hour"] * HOURS_PER_MONTH

    return {
        "vectors": n, "record_bytes": record_b, "data_gb": round(data_gb, 3),
        "lancedb": {"instance": inst, "compute": round(compute, 2), "ebs_gb": ebs_gb, "ebs": round(ebs, 2),
                    "s3_backup": round(backup, 2), "total": round(lance_total, 2),
                    # LanceDB is embedded (in-process), so if the API host already exists the
                    # incremental cost is storage only:
                    "incremental_if_embedded_in_existing_api_host": round(ebs + backup, 2)},
        "pinecone_serverless": {"storage": round(storage, 2), "read_units": round(ru), "reads": round(reads, 2),
                                "write_units": round(wu), "writes": round(writes, 2), "usage": round(usage, 2),
                                "total_with_minimum": round(serverless, 2)},
        "pinecone_pods_legacy": {"pods_p1x1": pods, "total": round(pod_cost, 2)},
        "savings_vs_serverless": round(serverless - lance_total, 2),
        "savings_vs_pods": round(pod_cost - lance_total, 2),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--queries-per-month", type=int, default=ASSUMPTIONS["queries_per_month"])
    args = ap.parse_args()
    a = dict(ASSUMPTIONS, queries_per_month=args.queries_per_month)
    rec = measured_record_bytes()
    rows = [costs(n, rec, a) for n in (100_000, 1_000_000, 10_000_000)]
    # sensitivity: where does serverless overtake self-hosted as query volume grows (10M vectors)?
    sens = []
    for qpm in (10_000, 100_000, 1_000_000, 10_000_000):
        r = costs(10_000_000, rec, dict(a, queries_per_month=qpm))
        sens.append({"queries_per_month": qpm, "lancedb": r["lancedb"]["total"],
                     "pinecone_serverless": r["pinecone_serverless"]["total_with_minimum"]})
    out = {"assumptions": {k: (v if k != "lancedb_instance_by_scale" else {str(kk): vv for kk, vv in v.items()})
                           for k, v in a.items()},
           "record_size": rec, "rows": rows, "query_volume_sensitivity_10M": sens}
    (P1 / "results").mkdir(exist_ok=True)
    (P1 / "results" / "cost_comparison.json").write_text(json.dumps(out, indent=2))
    L = ["# Monthly cost: self-hosted LanceDB vs Pinecone", "",
         f"Record size = {rows[0]['record_bytes']} bytes (384-d float32 vector 1,536 B + id 32 B + text {rec['text_bytes']} B "
         f"+ metadata {rec['metadata_bytes']} B; {rec['source']}). Query volume {a['queries_per_month']:,}/month.", "",
         "| Vectors | Data (GB) | LanceDB, dedicated VM ($/mo) | LanceDB, embedded in existing API host (storage only) | Pinecone serverless ($/mo) | Pinecone pods, legacy ($/mo) | Savings vs serverless (dedicated VM) |",
         "|---|---|---|---|---|---|---|"]
    for r in rows:
        L.append(f"| {r['vectors']:,} | {r['data_gb']} | {r['lancedb']['total']} ({r['lancedb']['instance']}) | "
                 f"{r['lancedb']['incremental_if_embedded_in_existing_api_host']} | "
                 f"{r['pinecone_serverless']['total_with_minimum']} (usage {r['pinecone_serverless']['usage']}) | "
                 f"{r['pinecone_pods_legacy']['total']} ({r['pinecone_pods_legacy']['pods_p1x1']} x p1.x1) | {r['savings_vs_serverless']} |")
    L += ["", "Query-volume sensitivity at 10M vectors:", "", "| Queries / month | LanceDB | Pinecone serverless |", "|---|---|---|"]
    for s_ in sens:
        L.append(f"| {s_['queries_per_month']:,} | {s_['lancedb']} | {s_['pinecone_serverless']} |")
    (P1 / "results" / "cost_comparison.md").write_text("\n".join(L) + "\n")
    print("\n".join(L))


if __name__ == "__main__":
    main()
