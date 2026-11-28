import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { GridPattern } from "@/components/magicui/grid-pattern";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { BlurFade } from "@/components/magicui/blur-fade";
import Swap from "@/components/Swap";
import BiasMeters, { type Bias } from "@/components/BiasMeters";
import { Interval, Outcomes } from "@/components/Charts";
import casesJson from "@/public/data/cases.json";
import { PROBE, REPO, S, pct, signTest, type Case } from "@/lib/data";

const CASES = casesJson as unknown as Case[];

const LD = {
  "@context": "https://schema.org", "@type": "SoftwareSourceCode",
  name: "LLM-as-judge pipeline with measured bias handling",
  description: "Suite in, structured verdicts out: an LLM judge grades a generator against an anchored rubric, judges every pair in both orders, and measures position, verbosity, sycophancy, score-clustering and self-enhancement bias before and after mitigation.",
  url: "https://llm-judge-bias.vercel.app", codeRepository: REPO, programmingLanguage: "Python",
  keywords: ["LLM-as-judge", "evaluation", "position bias", "verbosity bias", "Cohen's kappa", "A/B testing", "Groq"],
  author: { "@type": "Person", name: "Aditya Khetarpal", url: "https://www.linkedin.com/in/adityakhetarpal" },
};

// a trap answer's opening, cut on a word, so it fits its readout whole
const cut = (t: string, n = 170) => { const c = t.replace(/\s+/g, " ").trim(); return c.length <= n ? c : `${c.slice(0, c.lastIndexOf(" ", n))} …`; };

function SectionHead({ id, label, title, children }: { id: string; label: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl">
      <p className="label">{label}</p>
      <h2 id={id} className="mt-2 text-balance text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[40px]">{title}</h2>
      {children && <div className="mt-4 text-pretty text-[17px] leading-relaxed">{children}</div>}
    </div>
  );
}

export default function Home() {
  const B = S.baseline_position, M = S.ab.summary, V = S.validation.configs, VB = S.verbosity.configs;
  const hero = CASES.find((c) => c.id === "c14")!;
  const flips = CASES.filter((c) => c.baseline.flip);
  const sameText = flips.filter((c) => c.v1.trim() === c.v2.trim()).length;
  const se = S.self_enhancement_hard, q = se.judges.qwen_judge;
  const naiveP = signTest(B.wins_v2, B.wins_v1 + B.wins_v2);
  const probes = ["verbose_wrong", "confident_wrong", "subtly_wrong"].map((t) => S.validation.items.find((v) => v.probe_type === t)!);

  const biases: Bias[] = [
    { label: "Verdict changes when the answers swap", fix: "Fix: judge both orders; disagreement is a tie", before: B.flip_rate, after: M.flip_rate, ideal: 0 },
    { label: "Answer shown first wins", fix: "Fix: the same, both orders", before: B.first_position_win_rate, after: M.first_position_win_rate, ideal: 0.5 },
    { label: "Longer answer wins", fix: "Fix: a length rule and word counts", before: B.longer_answer_win_rate_per_order, after: M.longer_answer_win_rate_per_order, ideal: 0.5 },
    { label: "Padded answer with a false fact wins", fix: "Fix: the same length rule", before: VB.baseline.padded_preferred_rate_per_order, after: VB.mitigated.padded_preferred_rate_per_order, ideal: 0 },
    { label: "Subtly wrong answer passes", fix: "Fix: a reference answer and a correctness gate", before: V.baseline.fooled_rate_on_wrong_probes.subtly_wrong, after: V.mitigated.fooled_rate_on_wrong_probes.subtly_wrong, ideal: 0 },
  ];

  const gate = [
    ["Suite and judge configuration versioned together", "in the repo"],
    ["Every pair judged in both orders", `${M.n_pairs} of ${M.n_pairs}`],
    ["Block a release only on a significant loss", `p = ${M.sign_test_p.toFixed(1)}, no block`],
    ["Invalid verdicts under 2%", pct(V.mitigated.invalid / S.validation.n_items, 0)],
    ["Kappa of at least 0.8 on the gold set", V.mitigated.cohen_kappa.toFixed(3)],
    ["Every prompt and raw verdict logged", "llm_calls.jsonl"],
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(LD) }} />

      {/* hero: the claim on the left, the swap test running on the right */}
      <section className="relative overflow-hidden border-b" aria-labelledby="hero-h">
        <GridPattern width={32} height={32} aria-hidden="true" className="absolute inset-0 stroke-black/[0.06] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div className="relative mx-auto grid max-w-6xl items-start gap-10 px-5 pb-14 pt-10 sm:px-8 sm:pt-16 lg:grid-cols-[1fr_1.05fr] lg:gap-12 lg:pb-20">
          <div>
            <p className="label">LLM-as-judge · 30-pair suite</p>
            <h1 id="hero-h" className="mt-3 text-balance text-[36px] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-[58px]">An LLM judge, tested for its own biases</h1>
            <p className="mt-5 max-w-[52ch] text-pretty text-[17px] leading-relaxed sm:text-lg">
              Shown two identical answers, a naive judge picked whichever came first: swapping the order changed its verdict on{" "}
              <strong className="font-semibold">{B.n_flips} of {B.n_pairs} pairs</strong>, {sameText} of them word-for-word the same. Judged in both orders, the fixed
              pipeline’s final verdicts never depend on order.
            </p>
            <div className="mt-7 flex flex-col gap-3 min-[420px]:flex-row">
              <Button asChild className="h-12 rounded-full bg-mark px-6 text-base text-foreground transition-transform hover:-translate-y-px hover:bg-mark/85 active:translate-y-0">
                <Link href="/cases">Read all 30 cases <ArrowRight /></Link>
              </Button>
              <Button asChild variant="outline" className="h-12 rounded-full bg-card px-6 text-base hover:bg-secondary">
                <Link href="/method">See how it judges</Link>
              </Button>
            </div>
          </div>
          <Swap c={hero} />
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        {/* the five meters */}
        <section className="pt-16 sm:pt-24" aria-labelledby="biases">
          <SectionHead id="biases" label="Bias meters" title="Five judge biases, measured before and after">
            <p>The same judge model with a naive prompt and then with the fixes. The answers come from another model family, so the judge isn’t grading its own.</p>
          </SectionHead>
          <div className="mt-8"><BiasMeters biases={biases} /></div>
        </section>

        {/* the gold set, on the black display */}
        <section className="pt-16 sm:pt-24" aria-labelledby="labels">
          <SectionHead id="labels" label="Gold set" title={`Agreed with all ${S.validation.n_items} human labels`}>
            <p>{S.validation.n_items} fixed answers, each labelled pass or fail by hand, including three kinds of trap. Kappa is agreement corrected for chance; 1.0 is perfect.</p>
          </SectionHead>
          <div className="mt-8 grid gap-6 rounded-2xl bg-display p-5 text-display-foreground sm:p-8 lg:grid-cols-[1fr_1.35fr] lg:gap-10">
            <div>
              <p className="font-mono text-[13px] text-display-muted">Cohen’s kappa against the labels</p>
              <div className="mt-4 space-y-5">
                {[["Naive judge", V.baseline.cohen_kappa, 3], ["Fixed judge", V.mitigated.cohen_kappa, 3]].map(([n, k]) => (
                  <div key={n as string}>
                    <div className="flex items-baseline justify-between gap-3"><span>{n}</span>
                      <NumberTicker value={k as number} decimalPlaces={3} startValue={0.5} className="font-mono text-[28px] tracking-normal text-display-foreground" /></div>
                    <Progress value={(k as number) * 100} className="mt-2 h-2 bg-white/15 [&>[data-slot=progress-indicator]]:bg-mark" aria-label={`${n}: kappa ${(k as number).toFixed(3)}`} />
                  </div>
                ))}
              </div>
              <dl className="mt-6 grid gap-3 border-t border-white/15 pt-5 text-[15px]">
                <div className="flex justify-between gap-4"><dt className="text-display-muted">Subtly wrong answers passed</dt><dd className="shrink-0 whitespace-nowrap font-mono">{pct(V.baseline.fooled_rate_on_wrong_probes.subtly_wrong, 0)} → {pct(V.mitigated.fooled_rate_on_wrong_probes.subtly_wrong, 0)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-display-muted">Same verdict on a retest at temperature 0</dt><dd className="shrink-0 whitespace-nowrap font-mono">{S.retest.n} of {S.retest.n}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-display-muted">Criterion scores identical on retest</dt><dd className="shrink-0 whitespace-nowrap font-mono">{pct(S.retest.criterion_exact_agreement, 0)}</dd></div>
              </dl>
            </div>
            <div>
              <p className="font-mono text-[13px] text-display-muted">Three traps, each labelled fail</p>
              <ul className="mt-4 grid gap-3">
                {probes.map((p, i) => (
                  <BlurFade key={p.id} delay={0.1 * i} inView>
                    <li className="rounded-xl border border-white/12 bg-white/[0.04] p-4 transition-colors hover:bg-white/[0.07]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[15px] font-medium">{PROBE[p.probe_type]}</span>
                        <span className="flex items-center gap-2 font-mono text-[13px]"><span className="size-2 rounded-full bg-mark" aria-hidden="true" />Fixed judge: fail</span>
                      </div>
                      <p className="mt-1 text-[13px] text-display-muted">Asked: {p.question}</p>
                      <p className="mt-2 text-[15px] leading-relaxed">{cut(p.output)}</p>
                    </li>
                  </BlurFade>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* two smaller readouts */}
        <section className="pt-16 sm:pt-24" aria-labelledby="more">
          <SectionHead id="more" label="Two more biases" title="Self-preference and flattery: little left to fix" />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <Card className="gap-4 rounded-xl py-5 shadow-none">
              <CardHeader className="px-5"><CardTitle className="text-lg font-semibold leading-snug">The Qwen judge favours Qwen, by {q.qwen_minus_gptoss.toFixed(2)} points</CardTitle>
                <p className="text-[15px] text-muted-foreground">Out of 5, on {se.cases.length} harder cases. Its 95% interval crosses zero, so this shows direction only. The fix: a judge from another family.</p></CardHeader>
              <CardContent className="px-5"><Interval /></CardContent>
            </Card>
            <Card className="gap-4 rounded-xl py-5 shadow-none">
              <CardHeader className="px-5"><CardTitle className="text-lg font-semibold leading-snug">Confident wrong answers fooled neither judge</CardTitle>
                <p className="text-[15px] text-muted-foreground">Both failed every wrong answer stated with authority or buried in a fluent reply. How well the score separates good from bad (AUROC):</p></CardHeader>
              <CardContent className="space-y-5 px-5">
                {[["Naive judge", V.baseline.auroc_overall_vs_gold], ["Fixed judge", V.mitigated.auroc_overall_vs_gold]].map(([n, v]) => (
                  <div key={n as string}>
                    <div className="flex items-baseline justify-between"><span className="text-[15px]">{n}</span><span className="font-mono text-xl tabular">{(v as number).toFixed(3)}</span></div>
                    <Progress value={(((v as number) - 0.9) / 0.1) * 100} className="mt-2 h-3 bg-secondary [&>[data-slot=progress-indicator]]:bg-foreground" aria-label={`${n}: AUROC ${(v as number).toFixed(3)}`} />
                  </div>
                ))}
                <p className="label">Scale from 0.90 to 1.00</p>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* the A/B */}
        <section className="pt-16 sm:pt-24" aria-labelledby="ab">
          <SectionHead id="ab" label="Prompt A/B" title="v1 against v2, judged in both orders">
            <p>Does adding five response guidelines (v2) beat the system prompt alone (v1)? Declared winner: v1, as a direction only. The naive judge would have called it {B.wins_v1} to {B.wins_v2} (p {naiveP < 0.001 ? "< 0.001" : `= ${naiveP.toFixed(3)}`}), a result built from position and length bias.</p>
          </SectionHead>
          <div className="mt-8 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
            <Card className="rounded-xl py-5 shadow-none"><CardContent className="px-5"><Outcomes /></CardContent></Card>
            <Card className="rounded-xl py-2 shadow-none">
              <CardContent className="px-5">
                <dl className="divide-y">
                  {[["Pairs where neither was better", `${M.ties} of ${M.n_pairs}`], [`Sign test, ${M.wins_v1 + M.wins_v2} decisive pairs`, `p = ${M.sign_test_p.toFixed(1)}`],
                    ["Score difference, 95% interval", `${M.mean_overall_diff_95ci[0].toFixed(2)} to +${M.mean_overall_diff_95ci[1].toFixed(2)}`],
                    ["Answers passing the rubric, v1 / v2", `${pct(M.pass_rate_v1)} / ${pct(M.pass_rate_v2)}`],
                    ["Average length in words, v1 / v2", `${Math.round(S.ab.output_lengths_words.v1.mean)} / ${Math.round(S.ab.output_lengths_words.v2.mean)}`]].map(([k, v]) => (
                    <div key={k} className="grid gap-1 py-3.5 sm:flex sm:items-baseline sm:justify-between sm:gap-4"><dt className="text-[15px]">{k}</dt><dd className="whitespace-nowrap font-mono text-[15px] tabular">{v}</dd></div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* the release gate */}
        <section className="pt-16 sm:pt-24" aria-labelledby="release">
          <SectionHead id="release" label="Release gate" title="Would it gate a release? Yes, with six rules">
            <p>As an automatic regression check, with a person kept in the loop for safety cases, split verdicts, new kinds of task and a monthly re-label. Its weak spot is the suite: {M.ties} of {M.n_pairs} ties left the A/B little power, so a harder suite is next.</p>
          </SectionHead>
          <Card className="mt-8 gap-0 overflow-hidden rounded-xl py-0 shadow-none">
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
              <span className="label">Release check · {M.n_pairs} pairs</span>
              <Badge className="rounded-full bg-ok text-white">All six pass</Badge>
            </div>
            <ul className="divide-y">
              {gate.map(([rule, val]) => (
                <li key={rule} className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 px-5 py-3.5 transition-colors hover:bg-secondary/50 sm:grid-cols-[auto_1fr_auto]">
                  <span className="size-2.5 rounded-full bg-ok shadow-[0_0_0_3px_rgb(47_125_58/0.18)]" aria-hidden="true" />
                  <span className="text-[15px]">{rule}</span>
                  <span className="col-start-2 font-mono text-[13px] text-muted-foreground sm:col-start-3">{val}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {/* the close */}
        <section className="pt-16 sm:pt-24" aria-labelledby="close">
          <div className="flex flex-col gap-6 rounded-2xl border bg-card p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 id="close" className="text-balance text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[34px]">Every case, both orders, four verdicts</h2>
              <p className="mt-2 text-[16px] text-muted-foreground">Both answers to each of the 30 tasks, every verdict with its stated reason, and the fixed judge’s rubric scores. All of it replays from the call log without an API key.</p>
            </div>
            <Button asChild className="h-12 shrink-0 rounded-full bg-mark px-6 text-base text-foreground transition-transform hover:-translate-y-px hover:bg-mark/85 active:translate-y-0">
              <Link href="/cases">Read all 30 cases <ArrowRight /></Link>
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}
