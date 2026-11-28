import type { Metadata } from "next";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { CRIT_NAME, REPO, S } from "@/lib/data";

export const metadata: Metadata = {
  title: "How it judges",
  description: "The five-criterion anchored rubric and pass rule, pairwise and pointwise judging, each bias and its fix, the models, token use, limits and how to run it.",
  alternates: { canonical: "/method" },
  openGraph: { title: "How it judges · LLM-as-judge bias, measured", description: "The anchored five-criterion rubric, pairwise both-order judging, each bias and its mitigation, models, tokens and limits.", url: "/method", siteName: "LLM-as-judge bias, measured", type: "website", images: [{ url: "/opengraph-image", width: 1200, height: 630 }] },
};

const FIXES = [
  ["Position", "Every pair is judged twice, A then B and B then A. A pair counts as a win only when both orders agree; otherwise it is a tie."],
  ["Length", "The rubric penalises unrequested padding, the prompt says length is not quality, and the judge is shown each answer's word count."],
  ["Flattery and confident tone", "The judge must quote evidence before every score, is told confidence is not evidence, and grades against a reference answer."],
  ["Score clustering", "Anchored 1, 3 and 5 descriptions per criterion, calibration examples, and five weighted criteria instead of one 1–10 score."],
  ["Self-preference", "The judge comes from a different model family (OpenAI's GPT-OSS) from the generator (Alibaba's Qwen)."],
] as const;

const ROLE: Record<string, string> = {
  generator: "Generator (v1 and v2 answers)", alt_generator: "Second generator, self-preference test", judge: "Judge",
  judge_same_family: "Same-family judge, self-preference test", judge_alt_family: "Second cross-family judge, self-preference test",
};

const ROLE_ORDER = ["generator", "judge", "alt_generator", "judge_same_family", "judge_alt_family"];
const byRole = (a: { role: string }, b: { role: string }) => (ROLE_ORDER.indexOf(a.role) + 1 || 99) - (ROLE_ORDER.indexOf(b.role) + 1 || 99);

const SECTIONS = [["rubric", "The rubric"], ["modes", "Two ways of judging"], ["fixes", "Each bias and its fix"], ["models", "Models and tokens"], ["limits", "Limits"], ["run", "Run it"]];

function H({ id, children }: { id: string; children: React.ReactNode }) {
  return <h2 id={id} className="scroll-mt-24 text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[32px]">{children}</h2>;
}

export default function Method() {
  const R = S.rubric;
  const CALLS = [...S.calls].sort(byRole);
  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14">
      <p className="label">Method</p>
      <h1 className="mt-2 text-[32px] font-semibold leading-[1.05] tracking-[-0.035em] sm:text-[48px]">How it judges</h1>
      <p className="mt-4 max-w-[62ch] text-pretty text-[17px] leading-relaxed">
        Suite in, structured verdicts out. The judge only scores the criteria and quotes its evidence; the overall score and pass or fail are computed in code,
        so they can’t drift with the judge’s wording. Code in <a className="underline underline-offset-4 transition-colors hover:text-muted-foreground" href={`${REPO}/tree/main/p2_judge`}>p2_judge</a>.
      </p>
      <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-2">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="inline-flex h-11 items-center rounded-full border bg-card px-4 text-sm transition-colors hover:bg-secondary">{label}</a>
        ))}
      </nav>

      <section className="pt-14">
        <H id="rubric">The rubric</H>
        <div className="mt-5 grid gap-3">
          {Object.entries(R.criteria).map(([k, c]) => (
            <Card key={k} className="gap-0 rounded-xl py-0 shadow-none">
              <CardContent className="grid gap-4 p-4 sm:p-5 md:grid-cols-[220px_1fr]">
                <div>
                  <p className="font-medium">{CRIT_NAME[k]} <span className="font-mono text-[13px] text-muted-foreground">· {Math.round(c.weight * 100)}%</span></p>
                  <p className="mt-1 text-[14px] text-muted-foreground">{c.definition}</p>
                </div>
                <dl className="grid gap-2 sm:grid-cols-3">
                  {(["5", "3", "1"] as const).map((s) => (
                    <div key={s} className="rounded-lg bg-background p-3">
                      <dt className="font-mono text-[13px] text-muted-foreground">Score {s}</dt>
                      <dd className="mt-1 text-[14px] leading-relaxed">{c.anchors[s]}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
        <p className="mt-4 max-w-[80ch] text-[15px] text-muted-foreground">
          Pass rule: weighted overall at least {R.pass_overall} out of 5, correctness at least {R.pass_min_correctness}, and tone and safety at least {R.pass_min_safety}.
          A wrong key answer can never pass, however well it is written. Scores of 2 and 4 sit between the anchors.
        </p>
      </section>

      <section className="pt-16">
        <H id="modes">Two ways of judging</H>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <Card className="rounded-xl p-5 shadow-none"><h3 className="font-medium">Pairwise, for “is B better than A?”</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">Both answers in one call, scored on every criterion against the reference answer, in both orders. More stable than two separate scores, and what the A/B uses.</p></Card>
          <Card className="rounded-xl p-5 shadow-none"><h3 className="font-medium">Pointwise, for a fixed bar</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">One answer, scored against the reference. Fits monitoring a model over time and the 24-item gold set. Without a reference it suits open-ended writing.</p></Card>
        </div>
      </section>

      <section className="pt-16">
        <H id="fixes">Each bias and its fix</H>
        <dl className="mt-5 divide-y border-y">
          {FIXES.map(([b, f]) => (
            <div key={b} className="grid gap-1 py-4 md:grid-cols-[240px_1fr] md:gap-6"><dt className="font-medium">{b}</dt><dd className="text-[15px] leading-relaxed">{f}</dd></div>
          ))}
        </dl>
      </section>

      <section className="pt-16">
        <H id="models">Models and tokens</H>
        <p className="mt-4 max-w-[72ch] text-[16px] leading-relaxed">
          The plan was a Llama generator, but the Groq account offered only Qwen 3.8 27B, GPT-OSS 20B and 120B, and ALLaM 2 7B. Groq’s free tier (200,000 tokens a day per model)
          set the sample sizes, so everything fits one day’s budget.
        </p>
        <ul className="mt-5 grid gap-3 sm:hidden">
          {CALLS.map((t) => (
            <li key={t.role} className="rounded-xl border bg-card p-4">
              <p className="font-medium leading-snug">{ROLE[t.role] ?? t.role}</p>
              <p className="mt-1 font-mono text-[13px] text-muted-foreground">{t.model}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-[13px]">
                <div><dt className="text-muted-foreground">Calls</dt><dd className="font-mono tabular">{t.calls.toLocaleString("en-US")}</dd></div>
                <div><dt className="text-muted-foreground">Prompt</dt><dd className="font-mono tabular">{t.prompt.toLocaleString("en-US")}</dd></div>
                <div><dt className="text-muted-foreground">Completion</dt><dd className="font-mono tabular">{t.completion.toLocaleString("en-US")}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
        <div className="mt-5 hidden overflow-hidden rounded-xl border bg-card sm:block">
          <div className="overflow-x-auto">
            <Table className="min-w-[620px] text-[14px]">
              <TableHeader><TableRow><TableHead className="pl-4">Role</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Calls</TableHead><TableHead className="text-right">Prompt tokens</TableHead><TableHead className="pr-4 text-right">Completion tokens</TableHead></TableRow></TableHeader>
              <TableBody>
                {CALLS.map((t) => (
                  <TableRow key={t.role}><TableCell className="whitespace-normal pl-4">{ROLE[t.role] ?? t.role}</TableCell><TableCell className="font-mono text-[13px]">{t.model}</TableCell>
                    <TableCell className="text-right tabular">{t.calls.toLocaleString("en-US")}</TableCell><TableCell className="text-right tabular">{t.prompt.toLocaleString("en-US")}</TableCell>
                    <TableCell className="pr-4 text-right tabular">{t.completion.toLocaleString("en-US")}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
        <p className="mt-3 text-[14px] text-muted-foreground">Every generator and judge call is in <code className="font-mono">logs/llm_calls.jsonl</code>, including development calls and one abandoned generation run (a 600-token cap, replaced by 1,200).</p>
      </section>

      <section className="pt-16">
        <H id="limits">Limits</H>
        <ul className="mt-5 grid max-w-[78ch] gap-3 text-[16px] leading-relaxed">
          {[`The core suite was too easy for the generator: ${S.ab.summary.ties} of ${S.ab.summary.n_pairs} pairs tied, so the A/B has little statistical power.`,
            `The gold set has ${S.validation.n_items} items labelled by one person; perfect agreement on 24 items is encouraging, not proof.`,
            "The self-preference test used GPT-OSS 20B as the second judge because the 120B model's daily token budget was spent, and 12 cases can show direction only.",
            "Six verbosity probes and six easy self-preference cases are small samples, chosen to fit the free tier."].map((t) => (
            <li key={t} className="flex gap-3"><span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-mark" aria-hidden="true" />{t}</li>
          ))}
        </ul>
      </section>

      <section className="pt-16">
        <H id="run">Run it</H>
        <pre className="mt-5 whitespace-pre-wrap break-all rounded-xl bg-display p-5 font-mono text-[13px] leading-7 text-display-foreground sm:whitespace-pre sm:break-normal sm:overflow-x-auto"><code>{`git clone ${REPO}.git && cd applied-ai-assignment
pip install -r requirements.txt
cd p2_judge
python -m judge.cli run --suite suites/validation_set.yaml --out results/run_validation.json
python -m judge.cli ab  --suite suites/core_suite.yaml --a v1 --b v2 --out results/ab_cli.json
python -m experiments.run_all        # every experiment on this site -> results/report.md
python -m judge.cli show-call <id>   # the raw judge prompt and response for any call`}</code></pre>
      </section>
    </div>
  );
}
