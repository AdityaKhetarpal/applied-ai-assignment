// A line-for-line port of costs() in p1_rag/eval/cost_model.py, so the calculator gives the same dollars as the
// committed table. Every constant comes from results/cost_comparison.json (prices checked 2026-11-25).
import { S } from "./data";

const HOURS = 730;
const a = S.cost.assumptions as unknown as {
  embedding_dim: number; bytes_per_dim: number; id_bytes: number; monthly_churn_fraction: number;
  lancedb_instance_by_scale: Record<string, [string, number]>; ebs_gp3_per_gb_month: number; ebs_provision_factor: number;
  ebs_min_gb: number; s3_backup_per_gb_month: number; pinecone_storage_per_gb_month: number; pinecone_read_unit_per_million: number;
  pinecone_write_unit_per_million: number; pinecone_min_ru_per_query: number; pinecone_standard_monthly_minimum: number;
  pinecone_pod_p1x1_per_hour: number; pinecone_p1_capacity_768d: number;
};
const rec = S.cost.record_size;

export const SCALES = [100_000, 1_000_000, 10_000_000] as const;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function costs(n: (typeof SCALES)[number], q: number) {
  const recordB = a.id_bytes + rec.metadata_bytes + rec.text_bytes + a.embedding_dim * a.bytes_per_dim;
  const dataGb = (n * recordB) / 1e9;
  const [instance, hourly] = a.lancedb_instance_by_scale[String(n)];
  const compute = hourly * HOURS;
  const ebsGb = Math.max(a.ebs_min_gb, Math.ceil(dataGb * a.ebs_provision_factor));
  const ebs = ebsGb * a.ebs_gp3_per_gb_month;
  const backup = dataGb * a.s3_backup_per_gb_month;

  const storage = dataGb * a.pinecone_storage_per_gb_month;
  const reads = ((q * Math.max(a.pinecone_min_ru_per_query, dataGb)) / 1e6) * a.pinecone_read_unit_per_million;
  const writes = ((a.monthly_churn_fraction * n * Math.ceil(recordB / 1000)) / 1e6) * a.pinecone_write_unit_per_million;
  const usage = storage + reads + writes;

  const pods = Math.ceil(n / ((a.pinecone_p1_capacity_768d * 768) / a.embedding_dim));
  return {
    instance, dataGb, pods, recordB,
    lancedb: r2(compute + ebs + backup),
    embedded: r2(ebs + backup),
    serverless: r2(Math.max(a.pinecone_standard_monthly_minimum, usage)),
    serverlessUsage: r2(usage),
    podsTotal: r2(pods * a.pinecone_pod_p1x1_per_hour * HOURS),
  };
}
