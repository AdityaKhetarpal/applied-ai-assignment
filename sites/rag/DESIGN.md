# Cost-efficient RAG site: design rules

The site follows the **line map** direction: white ground, black type, one line colour (green) and one branch colour
(red), after transit wayfinding diagrams. The pipeline is drawn as a line: every question rides it from station to
station, and refusals leave on the red branch. Tokens live in `app/globals.css`; shadcn/ui reads them.

## Colour
| Token | Value | Use |
| --- | --- | --- |
| `--background` | `#ffffff` | page |
| `--card` | `#f4f4f2` | cards, footer |
| `--foreground` | `#141414` | text, station rings, the logo tile |
| `--muted-foreground` | `#565653` | secondary text |
| `--mark` | `#00985f` | the line: rules, line segments, markers |
| `--mark-ink` | `#007a4c` | text or links that need the line colour (passes AA on white) |
| `--branch` / `--branch-ink` | `#e2342c` / `#b8261f` | the refusal branch: lines / text |
| `--evidence` | `#d3f0e1` | labelled evidence highlight, text selection |

- Bright green and red are for lines and markers only. Text in those colours uses `--mark-ink` or `--branch-ink`.

## Type
- Overpass for text, Overpass Mono for labels. `.label` is 13px mono, uppercase, tracked, muted.

## Shape and the line grammar
- `--radius: 14px` scale: `rounded-lg` 14px, `rounded-xl` 18px; `rounded-full` for buttons and pills.
- Line segments are thick with round caps; stations are white circles with a black ring; a terminus is the larger
  ring. Branches drop with a rounded 90° bend and end in a square terminus.

## Logo
- The mark is an R drawn as a route: the green line leaves a white origin station and loops through the bowl;
  the leg is the red branch. Black rounded tile, same drawing in `app/icon.svg` and `Bullet` in
  `components/SiteHeader.tsx`. Change both together.

## Motion
- Motion follows the route (stations and passages fading in along the line) and respects `prefers-reduced-motion`.
- The home hero sits on drifting lines (`components/DriftLines.tsx`): 12 faint green waves and one bold one sliding slowly
  left behind a centred white card. Plain SVG and CSS (`.drift` in `globals.css`), stopped under reduced motion.
- Numbers are rendered as final values in the HTML: no count-up tickers.

## Words
- Every figure must match `public/data/summary.json` / `questions.json` (exported from `p1_rag/results`) and
  `p1_rag/README.md`.
- No take-home or "Problem 1" wording anywhere on the site.
- Plain language, first person ("I built", "I checked"). Write for a recruiter, not a reviewer: every number on the
  page should be one Aditya can explain in a sentence. Name a tool once with a plain gloss (LanceDB, "a free
  open-source library"); don't show metric names such as MRR, recall@k, p95, cosine similarity or IVF_PQ. The
  detail stays in `p1_rag/results/` for anyone who wants it.

## Pages and metadata
- Each page sets its own `title`, `description`, canonical and `openGraph` (title, description, url, siteName, type and
  `images: /opengraph-image`). A page-level `openGraph` replaces the layout's, so always include the image.
- `/questions` renders every question, answer and checker's note on the server; only the passages load in the browser.
