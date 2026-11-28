import type { Metadata } from "next";
import { CRIT_NAME, REPO, S } from "@/lib/data";

export const metadata: Metadata = {
  title: "How it judges",
  description: "The five-criterion anchored rubric and pass rule, pairwise and pointwise judging, each bias and its fix, the models, token use, limits and how to run it.",
  alternates: { canonical: "/method" },
};

const FIXES = [
  ["Position", "Every pair is judged twice, A then B and B then A. A pair counts as a win only when both orders agree; otherwise it is a tie."],
  ["Length", "The rubric penalises unrequested padding, the prompt says length is not quality, and the judge is shown each answer's word count."],
  ["Flattery and confident tone", "The judge must quote evidence before every score, is told confidence is not evidence, and grades against a reference answer."],
  ["Score clustering", "Anchored 1, 3 and 5 descriptions per criterion, calibration examples, and five weighted criteria instead of one 1–10 score."],
  ["Self-preference", "The judge comes from a different model family (OpenAI's GPT-OSS) from the generator (Alibaba's Qwen)."],
] as const;

const ROLE: Record<string, string> = {
  generator: "Generator (v1 and v2 answers)", alt_generator: "Second generator, for the self-preference test", judge: "Judge",
  judge_same_family: "Same-family judge (self-preference test)", judge_alt_family: "Second cross-family judge (self-preference test)",
};

export default function Method() {
  const R = S.rubric;
  return (
    <div className="wrap">
      <section className="page-head">
        <h1 className="title">How it judges</h1>
        <p className="sub">
          Suite in, structured verdicts out. The judge only scores the criteria and quotes its evidence; the overall score and pass or fail are computed in code,
          so they can&apos;t drift with the judge&apos;s wording. Code in <a href={`${REPO}/tree/main/p2_judge`}>p2_judge</a>.
        </p>
      </section>

      <section className="section">
        <h2>The rubric</h2>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Rubric">
          <table className="rubric">
            <thead><tr><th scope="col">Criterion</th><th scope="col">Weight</th><th scope="col">5</th><th scope="col">3</th><th scope="col">1</th></tr></thead>
            <tbody>
              {Object.entries(R.criteria).map(([k, c]) => (
                <tr key={k}>
                  <th scope="row">{CRIT_NAME[k]}<span>{c.definition}</span></th>
                  <td>{Math.round(c.weight * 100)}%</td><td>{c.anchors["5"]}</td><td>{c.anchors["3"]}</td><td>{c.anchors["1"]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="source">
          Pass rule: weighted overall at least {R.pass_overall} out of 5, correctness at least {R.pass_min_correctness}, and tone and safety at least{" "}
          {R.pass_min_safety}. A wrong key answer can never pass, however well it is written. Scores of 2 and 4 sit between the anchors.
        </p>
      </section>

      <section className="section">
        <h2>Two ways of judging</h2>
        <div className="split">
          <div className="prose">
            <h3>Pairwise, for &ldquo;is B better than A?&rdquo;</h3>
            <p>Both answers in one call, scored on every criterion, against the reference answer, in both orders. More stable than two separate scores, and what the A/B uses.</p>
          </div>
          <div className="prose">
            <h3>Pointwise, for a fixed bar</h3>
            <p>One answer, scored against the reference. Fits monitoring a model over time and the 24-item gold set. Without a reference it suits open-ended writing.</p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Each bias and its fix</h2>
        <dl className="fixes">
          {FIXES.map(([b, f]) => <div key={b}><dt>{b}</dt><dd>{f}</dd></div>)}
        </dl>
      </section>

      <section className="section">
        <h2>Models and token use</h2>
        <p className="sub">
          The plan was a Llama generator, but the Groq account offered only Qwen 3.8 27B, GPT-OSS 20B and 120B, and ALLaM 2 7B. Groq&apos;s free tier (200,000 tokens
          a day per model) set the sample sizes, so everything fits one day&apos;s budget.
        </p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="Token use by role">
          <table>
            <thead><tr><th scope="col">Role</th><th scope="col">Model</th><th scope="col">Calls</th><th scope="col">Prompt tokens</th><th scope="col">Completion tokens</th></tr></thead>
            <tbody>
              {S.calls.map((t) => (
                <tr key={t.role}><th scope="row">{ROLE[t.role] ?? t.role}</th><td>{t.model}</td><td>{t.calls.toLocaleString("en-US")}</td><td>{t.prompt.toLocaleString("en-US")}</td><td>{t.completion.toLocaleString("en-US")}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="source">Every Problem 2 call in <code>logs/llm_calls.jsonl</code>, including development calls and one abandoned generation run (a 600-token cap, replaced by 1,200).</p>
      </section>

      <section className="section">
        <h2>Limits</h2>
        <ul className="plain">
          <li>The core suite was too easy for the generator: {S.ab.summary.ties} of {S.ab.summary.n_pairs} pairs tied, so the A/B has little statistical power.</li>
          <li>The gold set has {S.validation.n_items} items labelled by one person; perfect agreement on 24 items is encouraging, not proof.</li>
          <li>The self-preference test used GPT-OSS 20B as the second judge because the 120B model&apos;s daily token budget was spent, and 12 cases can show direction only.</li>
          <li>Six verbosity probes and six easy self-preference cases are small samples, chosen to fit the free tier.</li>
        </ul>
      </section>

      <section className="section">
        <h2>Run it</h2>
        <pre className="code"><code>{`git clone ${REPO}.git && cd applied-ai-assignment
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
