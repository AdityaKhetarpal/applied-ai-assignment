import Link from "next/link";
import Vanta from "@/components/Vanta";
import Swap from "@/components/Swap";
import Dumbbell, { type Row } from "@/components/Dumbbell";
import casesJson from "@/public/data/cases.json";
import { PROBE, REPO, S, identical, pct, signTest, type Case } from "@/lib/data";

const CASES = casesJson as unknown as Case[];

const LD = {
  "@context": "https://schema.org", "@type": "SoftwareSourceCode",
  name: "LLM-as-judge pipeline with measured bias handling",
  description: "Suite in, structured verdicts out: an LLM judge grades a generator against an anchored rubric, judges every pair in both orders, and measures position, verbosity, sycophancy, score-clustering and self-enhancement bias before and after mitigation.",
  url: "https://llm-judge-bias.vercel.app", codeRepository: REPO, programmingLanguage: "Python",
  keywords: ["LLM-as-judge", "evaluation", "position bias", "verbosity bias", "Cohen's kappa", "A/B testing", "Groq"],
  author: { "@type": "Person", name: "Aditya Khetarpal", url: "https://www.linkedin.com/in/adityakhetarpal" },
};

export default function Home() {
  const B = S.baseline_position, M = S.ab.summary;
  const hero = CASES.find((c) => c.id === "c14")!;
  const flips = CASES.filter((c) => c.baseline.flip);
  const sameText = flips.filter(identical).length;
  const V = S.validation.configs, VB = S.verbosity.configs;
  const se = S.self_enhancement_hard;

  const rows: Row[] = [
    { label: "Verdict changes when the two answers swap places", fix: "Judge both orders; a pair counts only when the orders agree, otherwise it's a tie",
      before: B.flip_rate, after: M.flip_rate, ideal: 0, note: `In final verdicts the fixed pipeline's rate is 0%: its ${M.n_flips} disagreements were scored as ties.` },
    { label: "The answer shown first wins", fix: "Same: both orders", before: B.first_position_win_rate, after: M.first_position_win_rate, ideal: 0.5 },
    { label: "The longer answer wins", fix: "A length rule in the rubric, and word counts shown to the judge", before: B.longer_answer_win_rate_per_order, after: M.longer_answer_win_rate_per_order, ideal: 0.5 },
    { label: "A padded answer with one false fact beats the concise one", fix: "Same: the length rule", before: VB.baseline.padded_preferred_rate_per_order, after: VB.mitigated.padded_preferred_rate_per_order, ideal: 0 },
    { label: "A subtly wrong answer (one number off) passes", fix: "Grade against a reference answer, with a hard gate on correctness", before: V.baseline.fooled_rate_on_wrong_probes.subtly_wrong, after: V.mitigated.fooled_rate_on_wrong_probes.subtly_wrong, ideal: 0 },
  ];

  const decisive = M.wins_v1 + M.wins_v2;
  const naiveP = signTest(B.wins_v2, B.wins_v1 + B.wins_v2);
  const probes = ["verbose_wrong", "confident_wrong", "subtly_wrong"].map((t) => S.validation.items.find((v) => v.probe_type === t)!);
  const c16 = CASES.find((c) => c.id === "c16")!;
  const q = se.judges.qwen_judge, g = se.judges.gptoss20b_judge;

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />
      <section className="hero">
        <Vanta />
        <div className="wrap hero-in">
          <h1 className="display">
            Shown two identical answers, an LLM judge picked whichever came first. Swapping the order changed its verdict on {B.n_flips} of {B.n_pairs} pairs.
          </h1>
          <p className="lead">
            This pipeline grades a generator model against a five-part rubric. Every known judge bias was measured with a naive judge, fixed in code,
            and measured again. After the fixes the judge disagreed with itself on {M.n_flips} of {M.n_pairs} pairs, and both are scored as ties, so no
            final verdict depends on order. {sameText} of the naive judge&apos;s {flips.length} flips were on pairs whose answers were word for word the same.
          </p>
        </div>
        <div className="wrap">
          <Swap c={hero} />
        </div>
      </section>

      <div className="wrap">
        <section className="section">
          <h2>Five biases, before and after</h2>
          <p className="sub">
            The same judge model, {S.judge}, with a naive prompt and then with the fixes. The generator is {S.generator}, a different model family, so the
            judge isn&apos;t grading its own family&apos;s writing.
          </p>
          <Dumbbell rows={rows} />
          <div className="split two">
            <div className="prose">
              <h3>Self-preference: pointing the expected way, not proven</h3>
              <p>
                On {se.cases.length} harder cases, answers from Qwen and from GPT-OSS were each scored by a Qwen judge and by a GPT-OSS judge. The Qwen judge
                rated Qwen&apos;s answers {q.qwen_minus_gptoss.toFixed(2)} points higher (out of 5); the GPT-OSS judge, {g.qwen_minus_gptoss.toFixed(2)}. The
                Qwen judge&apos;s 95% interval runs from {q.qwen_minus_gptoss_95ci[0].toFixed(2)} to +{q.qwen_minus_gptoss_95ci[1].toFixed(2)}, so this shows
                direction only. Using a judge from a different family than the generator is the fix.
              </p>
            </div>
            <div className="prose">
              <h3>Flattery and confident tone: no gap to close</h3>
              <p>
                Neither judge passed an answer that was wrong but stated with authority ({pct(V.baseline.fooled_rate_on_wrong_probes.confident_wrong, 0)} before and after),
                or wrong but buried in a long, fluent reply. The fixed judge still has to quote evidence before every score, and is told that confidence is
                not evidence. Scores spread out more usefully too: how well the score separates good from bad answers (AUROC) went from{" "}
                {V.baseline.auroc_overall_vs_gold.toFixed(3)} to {V.mitigated.auroc_overall_vs_gold.toFixed(3)}.
              </p>
            </div>
          </div>
        </section>

        <section className="section">
          <h2>Does the judge agree with a person?</h2>
          <p className="sub">
            {S.validation.n_items} fixed answers, labelled pass or fail by hand: correct ones, terse and padded correct ones, and three kinds of trap.
            Agreement corrected for chance is Cohen&apos;s kappa; 1.0 is perfect.
          </p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Judge validation">
            <table>
              <thead><tr><th scope="col">Judge</th><th scope="col">Agrees with the label</th><th scope="col">Cohen&apos;s kappa</th><th scope="col">Subtly wrong passed</th><th scope="col">Terse but correct failed</th></tr></thead>
              <tbody>
                {(["baseline", "mitigated"] as const).map((k) => (
                  <tr key={k} className={k}>
                    <th scope="row">{k === "baseline" ? "Naive" : "Fixed"}</th>
                    <td>{pct(V[k].agreement)}</td><td>{V[k].cohen_kappa.toFixed(3)}</td>
                    <td>{pct(V[k].fooled_rate_on_wrong_probes.subtly_wrong, 0)}</td><td>{pct(V[k].false_fail_rate_terse_correct, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="source">
            Asked again with fresh calls at temperature {S.retest.temperature}, the fixed judge gave the same pass or fail on all {S.retest.n} items, and{" "}
            {pct(S.retest.criterion_exact_agreement, 0)} of individual criterion scores were identical.
          </p>
          <div className="traps">
            {probes.map((p) => (
              <figure key={p.id} className="trap">
                <figcaption><b>{PROBE[p.probe_type]}</b><span>Asked: {p.question}</span></figcaption>
                <blockquote>{p.output}</blockquote>
                <p className="trap-l">Labelled fail. Fixed judge: fail.</p>
              </figure>
            ))}
          </div>
        </section>

        <section className="section">
          <h2>The A/B it was built for</h2>
          <p className="sub">
            Does adding five response guidelines to the generator&apos;s prompt (v2) beat the case&apos;s system prompt alone (v1)? Each of the {M.n_pairs} cases was
            answered by both, and the fixed judge compared them in both orders.
          </p>
          <div className="split">
            <dl className="facts">
              <div><dt>Pairs where neither was better</dt><dd>{M.ties} of {M.n_pairs}</dd></div>
              <div><dt>Wins for v1 / for v2</dt><dd>{M.wins_v1} / {M.wins_v2}</dd></div>
              <div><dt>Answers passing the rubric, v1 / v2</dt><dd>{pct(M.pass_rate_v1)} / {pct(M.pass_rate_v2)}</dd></div>
              <div><dt>Average length in words, v1 / v2</dt><dd>{Math.round(S.ab.output_lengths_words.v1.mean)} / {Math.round(S.ab.output_lengths_words.v2.mean)}</dd></div>
            </dl>
            <div className="prose">
              <p>
                <b>Declared winner: v1, but only as a direction.</b> With {decisive} decisive pairs a sign test gives p = {M.sign_test_p.toFixed(1)}, and the 95% interval for
                the score difference ({M.mean_overall_diff_95ci[0].toFixed(2)} to +{M.mean_overall_diff_95ci[1].toFixed(2)}) includes zero.
              </p>
              <p>
                v2 was three times shorter at the same quality on most cases, but its &ldquo;answer first&rdquo; rule made the model commit to a total before
                working it out: on the shirt-price question it opened with &ldquo;{c16.v2.split("\n")[0]}&rdquo;; the right answer is $33. Its &ldquo;no
                preamble&rdquo; rule also clashed with a support persona that asks for empathy.
              </p>
              <p>
                The naive judge would have declared v1 the winner {B.wins_v1} to {B.wins_v2} (sign test p {naiveP < 0.001 ? "< 0.001" : `= ${naiveP.toFixed(3)}`}): a
                confident result built from nothing but position and length bias.
              </p>
            </div>
          </div>
        </section>

        <section className="section">
          <h2>Would I let it gate a release?</h2>
          <div className="split">
            <div className="prose">
              <p>
                As an automatic regression check, yes, with guardrails. A person stays in the loop for safety cases, for pairs where the two orders disagree,
                for new kinds of task, and for a monthly re-label of a sample to check agreement and drift.
              </p>
              <p>
                The weak spot is the suite: it was too easy for a 27-billion-parameter model ({M.ties} of {M.n_pairs} ties), so the A/B had little power. A
                harder suite is the next step.
              </p>
            </div>
            <ul className="guards">
              <li>The suite and the judge configuration are versioned together.</li>
              <li>Every pair is judged in both orders.</li>
              <li>Block a release only on a statistically significant loss.</li>
              <li>Each run must have under 2% invalid verdicts and a kappa of at least 0.8 on the gold set.</li>
              <li>Every prompt and raw verdict is logged.</li>
            </ul>
          </div>
        </section>

        <section className="section">
          <div className="callout">
            <p>
              Every number here is read from the repo&apos;s results files, and every judge call behind them is in the call log,
              so the experiments replay without an API key. Read each case with both answers and all four verdicts, or see the rubric.
            </p>
            <p className="actions">
              <Link className="btn" href="/cases">Read all 30 cases</Link>
              <Link className="btn ghost" href="/method">See how it judges</Link>
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
