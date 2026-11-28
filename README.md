# Applied AI / ML take-home: cost-efficient RAG + LLM-as-judge

Two independent projects that share one small LLM client (`common/`):

| | Problem 1: Cost-efficient RAG | Problem 2: LLM-as-judge pipeline |
|---|---|---|
| Folder | [`p1_rag/`](p1_rag/README.md) | [`p2_judge/`](p2_judge/README.md) |
| Core stack | LanceDB (FAISS benchmarked as a second store), `BAAI/bge-small-en-v1.5` (384-d), FastAPI | YAML suites, anchored 5-criterion rubric, pairwise both-order judging, bias experiments |
| LLMs (Groq) | answers: `qwen/qwen3.8-27b` · answer judge: `openai/gpt-oss-20b` | generator: `qwen/qwen3.8-27b` · judge: `openai/gpt-oss-120b` |
| Results | [`p1_rag/results/`](p1_rag/results) | [`p2_judge/results/report.md`](p2_judge/results/report.md) |

**Websites** (one per problem, built from the committed results, no API calls):
[cost-efficient-rag.vercel.app](https://cost-efficient-rag.vercel.app) ·
[llm-judge-bias.vercel.app](https://llm-judge-bias.vercel.app)

## Repository layout

```
common/            llm.py (Groq/OpenAI-compatible client: audit log + replay cache + token ledger + rate limits)
                   jsonparse.py (robust JSON extraction/repair for judge verdicts)
p1_rag/            rag/ (loaders, chunking, embedder, LanceDB store, FAISS store, pipeline, FastAPI, CLI)
                   eval/ (questions.yaml, metrics, retrieval/answer evals, cost model, scale benchmark)
                   corpus/manifest.yaml (20 pinned public docs) · results/
p2_judge/          judge/ (rubric, prompts, judge engine, suite loader, stats, CLI)
                   suites/ (core_suite 30 cases, validation_set 24 gold-labelled, verbosity_probes 6)
                   experiments/ (run_all.py, report.py) · results/
logs/llm_calls.jsonl   every LLM call: full request, raw response, tokens, latency (auditable + replayable)
docs/              architecture diagrams (Graphviz source + PNG)
tests/             offline unit tests (no API key, no model download)
sites/             the two websites (Next.js): rag/ and judge/, plus export_data.py, which turns results/ and the
                   call log into the JSON the sites read (python sites/export_data.py)
```

## Quick start (about 5 minutes)

```bash
git clone https://github.com/AdityaKhetarpal/applied-ai-assignment.git && cd applied-ai-assignment
python -m venv .venv && source .venv/bin/activate      # optional
pip install -r requirements.txt
cp .env.example .env                                    # add GROQ_API_KEY for live calls (optional)
python -m pytest -q tests                               # 33 offline tests

# Problem 1
python p1_rag/scripts/fetch_corpus.py                   # 20 pinned docs, sha256-checked
cd p1_rag && python -m rag.cli ingest && python -m rag.cli ingest   # 2nd run: 0 writes, same count
python -m rag.cli query "How many experts do Qwen3 MoE models have?"
uvicorn rag.api:app --port 8000                         # POST /query
cd ..

# Problem 2
cd p2_judge && python -m experiments.run_all            # all experiments -> results/report.md
```

**No API key?** Every LLM call made for the reported results is in `logs/llm_calls.jsonl`. The client
replays an identical request from that log instead of calling the API, so all evaluation scripts
reproduce the committed numbers offline. Set `LLM_CACHE=off` to force fresh calls.

## Configuration and secrets

All configuration is environment variables (`.env.example` lists every one with its default).
The only secret is `GROQ_API_KEY`; `.env` is git-ignored and no key appears in code, logs or results.
Generator and judge models are set independently (`GEN_MODEL`, `JUDGE_MODEL`, `RAG_MODEL`, `P1_JUDGE_MODEL`).

## Why Qwen and not Llama

The plan was a Llama generator, but the Groq account used here exposes only `qwen/qwen3.8-27b`,
`openai/gpt-oss-20b`, `openai/gpt-oss-120b` and `allam-2-7b`. Qwen (Alibaba) generates and GPT-OSS (OpenAI)
judges, which keeps generator and judge in different model families. Swap via env vars if Llama is available.

## Free-tier limits that shaped the experiments

Groq's free tier allows 200K tokens/day and 8K tokens/minute per model. Sample sizes (28 RAG questions,
30 A/B cases, 24 validation items, 6 verbosity probes, 6 self-enhancement cases) were chosen so the whole
evaluation fits one day's budget. Token use per role is in `p1_rag/results/answer_metrics.json` and
`p2_judge/results/usage.json`.
