# Applied AI projects: cost-efficient RAG + LLM-as-judge

Two AI projects I built, in one repo. They share a small helper for calling AI models (`common/`).

| | Cost-efficient RAG | LLM-as-judge |
|---|---|---|
| What it does | Answers questions about 20 public AI documents, with a source for every sentence, using free LanceDB instead of a paid database | Uses one AI model to grade another model's answers against a clear scorecard, and measures how fair that grading is |
| Website | [cost-efficient-rag.vercel.app](https://cost-efficient-rag.vercel.app) | [llm-judge-bias.vercel.app](https://llm-judge-bias.vercel.app) |
| Code and details | [`p1_rag/`](p1_rag/README.md) | [`p2_judge/`](p2_judge/README.md) |
| Results | [`p1_rag/results/`](p1_rag/results) | [`p2_judge/results/report.md`](p2_judge/results/report.md) |

Both websites are built from the results files in this repo. They don't call any AI model.

## What's in the repo

```
common/          the helper for calling AI models (saves every call to a log, replays it later)
p1_rag/          the RAG project: app code, test questions, checks and results
p2_judge/        the LLM-as-judge project: judge code, test cases, experiments and results
logs/            llm_calls.jsonl, every AI call I made for the results
docs/            diagrams
tests/           tests that run offline, no API key needed
sites/           the two websites (Next.js), plus export_data.py, which turns the results into the data the sites read
```

## Run it (about 5 minutes)

```bash
git clone https://github.com/AdityaKhetarpal/applied-ai-assignment.git && cd applied-ai-assignment
pip install -r requirements.txt
cp .env.example .env                       # add a GROQ_API_KEY only if you want live AI calls
python -m pytest -q tests                  # offline tests

# Cost-efficient RAG
python p1_rag/scripts/fetch_corpus.py      # download the 20 documents
cd p1_rag && python -m rag.cli ingest      # split, embed and store them
python -m rag.cli query "How many experts do Qwen3 MoE models have?"
cd ..

# LLM-as-judge
cd p2_judge && python -m experiments.run_all   # every experiment, written to results/report.md
```

**No API key?** Every AI call behind the results is saved in `logs/llm_calls.jsonl`. When the same request comes
again, the helper reads the saved answer instead of calling the API, so all the checks give the same numbers
offline. Set `LLM_CACHE=off` to make fresh calls.

## Settings

All settings are environment variables, listed with their defaults in `.env.example`. The only secret is
`GROQ_API_KEY`. The `.env` file is never committed, and no key appears in the code, logs or results.

## Why Qwen and not Llama

I planned to use Llama, but my Groq account only offers `qwen/qwen3.8-27b`, `openai/gpt-oss-20b`,
`openai/gpt-oss-120b` and `allam-2-7b`. So Qwen (from Alibaba) writes the answers and GPT-OSS (from OpenAI) grades
them. Using models from different companies keeps the grader from favouring its own family. You can switch models
with the environment variables.

## Built on a free tier

Groq's free tier allows 200K tokens a day and 8K a minute per model. I kept the test sets small (28 RAG questions,
30 A/B cases, 24 checked answers, 6 length tests, 6 self-preference cases) so everything fits in one day's budget.
Token use is in `p1_rag/results/answer_metrics.json` and `p2_judge/results/usage.json`.
