import { Badge } from "@/components/ui/badge";
import { BlurFade } from "@/components/magicui/blur-fade";
import PassageText, { CitedText, tidy } from "@/components/PassageText";
import { ms, type Question } from "@/lib/data";
import { cn } from "@/lib/utils";

// One real question as it ran: the five passages retrieval handed the model, in rank order, then the cited answer.
export default function RideAlong({ q, nChunks }: { q: Question; nChunks: number }) {
  const cited = Number(/\[(\d+)\]/.exec(q.answer)?.[1] ?? 0);
  return (
    <div className="grid gap-8 lg:grid-cols-[0.9fr_1.3fr] lg:gap-12">
      <div>
        <p className="label">Question {Number(q.id.slice(1))} of the evaluation</p>
        <p className="mt-3 text-[24px] font-bold leading-snug tracking-[-0.01em] sm:text-[28px]">{q.question}</p>
        <p className="mt-4 text-[15px] text-muted-foreground">
          Embedding the question took {ms(q.latency_ms.embed_ms)}, searching {nChunks} passages {ms(q.latency_ms.retrieve_ms)}, and writing the answer {ms(q.latency_ms.llm_ms)}.
        </p>
        <div className="mt-6 rounded-[var(--radius)] bg-foreground p-5 text-background">
          <p className="font-mono text-[12px] uppercase tracking-[0.1em] text-white/70">Answer</p>
          <p className="mt-2 text-[18px] leading-snug [&_a]:border-[#7ee0b4] [&_a]:text-[#7ee0b4] [&_a:hover]:bg-[#7ee0b4] [&_a:hover]:text-foreground">
            <CitedText text={q.answer} prefix="ride" />
          </p>
          <p className="mt-3 text-[14px] text-white/75">
            The judge model found {q.claims_supported} of {q.claims_total} claims supported by the cited passage. Gold answer: “{q.gold}”.
          </p>
        </div>
      </div>

      <ol aria-label="The five passages retrieval returned, best match first" className="relative before:absolute before:top-5 before:bottom-5 before:left-[17px] before:w-[6px] before:rounded-full before:bg-mark">
        {q.passages.map((p, i) => {
          const isCited = p.n === cited;
          return (
            <li key={p.n} id={`ride-p${p.n}`} className="relative grid scroll-mt-24 grid-cols-[40px_1fr] gap-x-3 pb-3 last:pb-0">
              <span aria-label={`Rank ${p.n}`}
                className={cn("relative z-10 mt-3 grid size-10 place-items-center rounded-full border-[5px] bg-white text-[15px] font-extrabold",
                  isCited ? "border-mark-ink bg-mark-ink text-white" : "border-foreground")}>
                {p.n}
              </span>
              <BlurFade delay={0.08 * i} inView>
                <div className={cn("rounded-[var(--radius)] border px-4 py-3 transition-colors", isCited ? "border-mark-ink border-2 bg-white" : "bg-card")}>
                  <p className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    <span>{p.title}{p.page ? `, page ${p.page}` : ""}</span>
                    {isCited && <Badge className="rounded-full bg-mark-ink px-2 text-white">cited</Badge>}
                  </p>
                  {isCited ? <PassageText p={p} around={170} className="mt-1" /> : <p className="mt-1 line-clamp-2 text-[15px] leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{tidy(p.text.slice(0, 220))}</p>}
                </div>
              </BlurFade>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
