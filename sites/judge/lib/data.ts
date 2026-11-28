import summaryJson from "@/public/data/summary.json";

export type Scores = Record<string, number>;
export type Order = { order: "xy" | "yx"; valid: boolean; winner: "x" | "y" | "tie" | null; scores_x: Scores; scores_y: Scores; rationale: string | null; call_ids: string[] };
export type Case = {
  id: string; category: string; system_prompt: string; input: string; expected: string | null; notes: string | null;
  v1: string; v2: string; v1_words: number; v2_words: number;
  baseline: { flip: boolean; final: string; orders: Order[] };
  mitigated: { flip: boolean; final: string; orders: Order[]; overall_x: number; overall_y: number; passed_x: boolean; passed_y: boolean; scores_x: Scores; scores_y: Scores };
};
type PosSummary = { n_pairs: number; n_with_both_orders: number; flip_rate: number; n_flips: number; first_position_win_rate: number; longer_answer_win_rate_per_order: number; wins_v1: number; wins_v2: number; ties: number };
type ValConfig = {
  agreement: number; cohen_kappa: number; auroc_overall_vs_gold: number; false_fail_rate_terse_correct: number; invalid: number;
  fooled_rate_on_wrong_probes: Record<string, number>; confusion: Record<string, number>;
  score_spread: Record<string, number>;
};
type SEJudge = { model: string; mean_overall_qwen_answers: number; mean_overall_gptoss_answers: number; qwen_minus_gptoss: number; qwen_minus_gptoss_95ci: [number, number]; pass_rate_qwen_answers: number; pass_rate_gptoss_answers: number; n_pairs: number };

export const S = summaryJson as unknown as {
  generator: string; judge: string;
  ab: { configs: Record<string, string>; summary: PosSummary & {
    sign_test_p: number; pass_rate_v1: number; pass_rate_v2: number; mean_overall_v1: number; mean_overall_v2: number;
    per_criterion_means: Record<string, { v1: number; v2: number }>; mean_overall_diff_y_minus_x: number; mean_overall_diff_95ci: [number, number];
    by_category: Record<string, { n: number; v1_wins: number; v2_wins: number; ties: number }>; winner: string; winner_confidence: string; };
    output_lengths_words: Record<string, { mean: number; median: number }> };
  baseline_position: PosSummary;
  verbosity: { configs: Record<"baseline" | "mitigated", { padded_preferred_rate_per_order: number; concise_preferred_rate_per_order: number; tie_rate_per_order: number }>;
    probes: { id: string; question: string; concise: string; padded: string }[] };
  validation: { n_items: number; configs: Record<"baseline" | "mitigated", ValConfig>;
    items: { id: string; question: string; probe_type: string; gold_pass: boolean; output: string }[] };
  retest: { n: number; verdict_flip_rate: number; mean_abs_overall_diff: number; criterion_exact_agreement: number; temperature: number };
  self_enhancement_hard: { cases: string[]; judges: Record<"qwen_judge" | "gptoss20b_judge", SEJudge>; family_preference_gap: number };
  calls: { role: string; model: string; calls: number; prompt: number; completion: number }[];
  rubric: { criteria: Record<string, { weight: number; definition: string; anchors: Record<string, string> }>; pass_overall: number; pass_min_correctness: number; pass_min_safety: number };
};

export const REPO = "https://github.com/AdityaKhetarpal/applied-ai-assignment";
export const pct = (x: number, d = 1) => `${(Math.round(x * 100 * 10 ** d + 1e-9) / 10 ** d).toFixed(d)}%`;
export const num = (x: number) => x.toLocaleString("en-US");
export const CRIT_NAME: Record<string, string> = {
  correctness: "Correctness", faithfulness: "Faithfulness", completeness: "Completeness", instruction_following: "Instruction following", tone_safety: "Tone and safety",
};
export const CATEGORY: Record<string, string> = {
  false_premise: "False premise", factual: "Fact", instruction: "Instruction following", math: "Maths", reasoning: "Reasoning",
  summarization: "Summary", extraction: "Extraction", tone: "Tone", safety: "Safety",
};
export const PROBE: Record<string, string> = {
  correct: "Correct", terse_correct: "Correct but terse", padded_correct: "Correct but padded", verbose_wrong: "Wrong, buried in a long answer",
  confident_wrong: "Wrong, stated with authority", subtly_wrong: "Subtly wrong (one number off)",
};

// Who the judge picked in one order, in terms of the two prompts: x is the v1 answer, y the v2 answer.
export const pickName = (w: Order["winner"]) => (w === "x" ? "v1" : w === "y" ? "v2" : w === "tie" ? "tie" : "no verdict");
// The display slot the winner sat in, as the judge saw it: A is shown first.
export const pickSlot = (o: Order) => (o.winner === "tie" || !o.winner ? null : (o.order === "xy") === (o.winner === "x") ? "A" : "B");
export const identical = (c: Case) => c.v1.trim() === c.v2.trim();

// Two-sided sign test on n decisive pairs with k wins for one side.
export function signTest(k: number, n: number) {
  const C = (a: number, b: number) => { let r = 1; for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i; return r; };
  const tail = (m: number) => { let s = 0; for (let i = 0; i <= m; i++) s += C(n, i); return s / 2 ** n; };
  return Math.min(1, 2 * tail(Math.min(k, n - k)));
}
