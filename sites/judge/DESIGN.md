# LLM-as-judge site: design rules

The site follows the **Instrument panel** direction: a grey panel, black type, small mono labels, and one orange
used for needles, LEDs and the main button. Tokens live in `app/globals.css`; shadcn/ui reads them.

## Colour
| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#e3e3df` | page (the grey panel) |
| `--card` | `#f2f2ef` | cards, header CTA outline buttons |
| `--foreground` / `--display` | `#111111` | text; the black display panel |
| `--muted-foreground` | `#55554f` | secondary text (5.8:1 on the page) |
| `--mark` | `#ff5a1f` | needles, LEDs, the main button, "flipped" badges |
| `--ok` | `#2f7d3a` | release-gate pass only |

- Orange is never used for small text on the grey: it fails contrast there (2.4:1). Use it as a fill, with black text on top.
- `components/Mark.tsx` and `app/icon.svg` repeat the hex values above. Change them together with the tokens.

## Type
- Sora for text, Space Mono for labels and numbers. `.label` (13px mono, muted) is the instrument label.
- Body is 15px (secondary) and 17px (lead). Inner-page H1 is 48px on desktop.

## Shape
- Radius scale from `--radius: 14px`: `rounded-lg` 14px, `rounded-xl` 18px for cards and large panels,
  `rounded-full` for buttons, toggles and pills. Don't use `rounded-2xl` for panels: it falls outside the scale (16px).
- Every meter uses the shared dial geometry in `lib/dial.ts` (240° arc), so 0% and 100% sit on the arc ends.

## Motion
- Motion explains something (the swap test, a needle moving between naive and mitigated) or it goes.
- Respect `prefers-reduced-motion` (handled globally in `globals.css` and in `Swap.tsx`).
- Numbers are rendered as final values in the HTML: no count-up tickers or reveal-on-scroll for content.

## Words
- The two judge configurations are the **naive judge** and the **mitigated judge**, as in `p2_judge/README.md`.
  Prompt versions produce the **v1 answer** and the **v2 answer**.
- Every figure must match `public/data/summary.json` (exported from `p2_judge/results`) and `p2_judge/README.md`.
- No take-home or "Problem 2" wording anywhere on the site.

## Pages and metadata
- Each page sets its own `title`, `description`, canonical and `openGraph` (title, description, url, siteName, type and
  `images: /opengraph-image`). A page-level `openGraph` replaces the layout's, so always include the image.
- The share image is `app/opengraph-image.tsx` (also used as the X image).
