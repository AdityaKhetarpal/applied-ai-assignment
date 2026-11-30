# Cost-efficient RAG on LanceDB

A small tool that answers questions about 20 public AI documents and shows where each answer came from.

It looks up the right passages first, then an AI model writes the answer from those passages only. That is
what RAG (retrieval-augmented generation) means. The search index runs inside the app with
[LanceDB](https://lancedb.com), a free open-source library, instead of a paid service like Pinecone.

Live site: [cost-efficient-rag.vercel.app](https://cost-efficient-rag.vercel.app)

![architecture](../docs/architecture_p1.png)

## How it works

Once, when the documents are loaded:

1. **Collect.** `scripts/fetch_corpus.py` downloads 20 public documents (PDF, HTML, Markdown), each pinned to an exact version.
2. **Clean and split.** The text is pulled out and split into pieces of about 500 tokens, with a small overlap. That gives 377 pieces.
3. **Turn into numbers.** A small free model (`bge-small-en-v1.5`) turns each piece into a list of numbers that captures its meaning.
4. **Store.** The pieces and their numbers go into one LanceDB table. Loading again doesn't create duplicates.

For every question:

5. **Search and check.** The question is turned into numbers the same way and LanceDB finds the 5 closest pieces.
   If even the best one is a weak match, the tool says it can't help and doesn't call the AI at all.
6. **Answer with sources.** An AI model (Qwen, on Groq's free tier) writes the answer with a piece number after every
   sentence. If the pieces don't contain the answer, it has to say so.

## Results

I wrote 28 test questions by hand: 25 the documents answer (each with the sentence that answers it) and 3 that
sound related but aren't in the documents. I also tried 4 off-topic questions.

| What I checked | Result |
|---|---|
| Questions answered right | 23 of 25 |
| The right passage was among the 5 the AI read | 24 of 25 |
| Said "not in the documents" when that was true | 3 of 3 |
| Off-topic questions stopped before the AI was called | 4 of 4 |
| Answers whose sources point to a real passage | 100% |
| Typical time for an answer | about 0.8 seconds |

A second AI model from a different company (`gpt-oss-20b`) checked each answer against the passages and against the
answer I expected.

**The two misses.** For "What do the three Ms in BGE-M3 stand for?" the search didn't find the right passage, so the
tool said it couldn't find the answer rather than making one up. For "Which retrieval metrics can BEIR evaluate a
model with?" the answer listed one more metric than I expected. It matched the passage, but I count it as wrong.

**What made the biggest difference** was the piece size. I tried four sizes, and pieces of about 500 tokens put the
right passage in front of the AI for 24 of 25 questions. The smaller sizes managed 20 at best.

## Cost

My test set is small, so I priced a bigger version: 1 million pieces and 100,000 questions a month, with AWS and
Pinecone prices checked on 25 November 2026.

| Option | Per month |
|---|---|
| LanceDB inside a server I already run (storage and backup only) | $1.67 |
| LanceDB on its own small AWS server | $40.80 |
| Pinecone serverless ($50 monthly minimum) | $50.00 |
| Pinecone pods (always on) | $81.03 |

Running it myself isn't always cheaper. For a huge index (10 million pieces) at the same number of questions,
Pinecone serverless is about $9 a month cheaper than my own server. And if the tool had to stay up around the clock with a
team on call, a managed service would be worth paying for.

## What I'd improve next

- 28 questions is a small test. One question moves a score by 4 points.
- I picked the piece size using the same questions I scored it on, so the search results look a little better than they would on new questions.
- The right passage came first only 60% of the time. A step that re-sorts the top results more carefully is the next thing I'd add.
- It runs on one machine with no spare copy.
- The answers were graded by a second AI model, and I didn't check its grades against a person's.

## Run it

```bash
pip install -r ../requirements.txt
python scripts/fetch_corpus.py                       # download the 20 documents
python -m rag.cli ingest                             # split, embed and store them
python -m rag.cli query "How many experts do Qwen3 MoE models have?"
uvicorn rag.api:app --port 8000                      # the same thing as a web API: POST /query

python -m eval.run_retrieval_eval                    # did the search find the right passage?
python -m eval.run_answer_eval                       # were the answers right?
python -m eval.cost_model                            # the cost table
```

Every AI call is saved in `logs/llm_calls.jsonl`, so the answer checks rerun with the same results without an API key.

## Files

- `rag/` the app: loading, splitting, embedding, the LanceDB table, the answer step, the API and the command line
- `eval/questions.yaml` the 28 test questions and the sentence that answers each one
- `eval/` the scripts that check the results
- `results/` every number above, plus more detail
- `corpus/manifest.yaml` where each document comes from and its licence
