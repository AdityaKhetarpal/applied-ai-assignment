# Monthly cost: self-hosted LanceDB vs Pinecone

Record size = 3051 bytes (384-d float32 vector 1,536 B + id 32 B + text 1302 B + metadata 181 B; measured on 377 chunks). Query volume 100,000/month.

| Vectors | Data (GB) | LanceDB, dedicated VM ($/mo) | LanceDB, embedded in existing API host (storage only) | Pinecone serverless ($/mo) | Pinecone pods, legacy ($/mo) | Savings vs serverless (dedicated VM) |
|---|---|---|---|---|---|---|
| 100,000 | 0.305 | 26.14 (t4g.medium (2 vCPU, 4 GiB)) | 1.61 | 50.0 (usage 0.75) | 81.03 (1 x p1.x1) | 23.86 |
| 1,000,000 | 3.051 | 40.8 (r7g.medium (1 vCPU, 8 GiB)) | 1.67 | 50.0 (usage 7.49) | 81.03 (1 x p1.x1) | 9.2 |
| 10,000,000 | 30.51 | 83.84 (r7g.large (2 vCPU, 16 GiB)) | 5.66 | 74.88 (usage 74.88) | 405.15 (5 x p1.x1) | -8.96 |

Query-volume sensitivity at 10M vectors:

| Queries / month | LanceDB | Pinecone serverless |
|---|---|---|
| 10,000 | 83.84 | 50.0 |
| 100,000 | 83.84 | 74.88 |
| 1,000,000 | 83.84 | 514.23 |
| 10,000,000 | 83.84 | 4907.67 |
