# Token Radar — reviewer notes

Entry for `token-radar-01`. Everything on the page is computed from the sealed snapshot dated 2026-11-14
(DefiLlama protocols endpoint, fetched once by the house). `main.ts` writes `data.js` beside the page; the
page itself makes no network request and reads no live data.

## 1. A working radar

`board.json` ranks 196 pre-token protocols by `implied_value_usd`, highest first. The house watchlist is
covered in full — 40 of 40 slugs; the remaining 156 rows are early discoveries below the house floor that
the same model surfaced, which the task allows. The 30 protocols whose record carries a token
(`gecko_id` or `symbol`) are set aside, never ranked, and browsable in the page's Live tokens view. Ranks
are 1..196 with no gaps, and the rank cells in the screenshots are the board's rows, not a filtered
view's numbering. `renderBoard` reads the same `rows` array in `data.js`, so a number on screen is the
number in `board.json`.

## 2. The value model

Each row carries its own `model` object. The implied value is

    TVL × 12% capture × 7d-growth multiplier × age-stage multiplier
        × category multiplier × chain-footprint multiplier

with farm effort as the divisor for the farm score. Growth comes from `change_7d`, age from `listed_at`
against the snapshot date, category and chains from the protocol's own fields. The 12% capture and the
stage tables are constants of one model applied to every row; no per-protocol value, name list or
funding claim is hardcoded, and membership of the house watchlist is **not** a value factor — it is only
a coverage check. The snapshot has no funding field, and the page says so. `impliedLedger` renders the
full ledger in the detail view, so a reviewer can trace rank #1 from TVL base to the final implied value
and farm score. The model sandbox recomputes a what-if top 10 from the same inputs, so the formula can be
probed without changing the submitted ranking.

## 3. Farm plans

Every row carries seven steps written for its category and age. Each step ends with its cost and its
time; `farmSteps` splits those tails into the Cost and Time chips shown in the detail view, so the plan
is concrete rather than a slogan.

## 4. The dashboard

`sortRows` is the header sort (default is implied value, descending); `applyFilters` handles the search
box, category select, chain select and watchlist toggle; `liveTable` browses the 30 set-aside
token-bearing protocols; `detailPanel` opens the per-protocol view; `exportCsv` downloads the current
view. `auditPanel` reports a live audit of the shipped model: all 758 snapshot protocols accounted for
(196 ranked + 30 live + 532 set aside), the top-10 overlap when one model term is neutralized, and a
deterministic 200-draw bootstrap of rank #1 under ±10% multipliers. `verdictOf` labels each row Farm,
Watch or Thin from its farm score. The screenshots are the board, the detail view for rank #1, the
watchlist-filtered board and the model sandbox.

## 5. The page

One palette (navy ground, cyan for watchlist, amber for early discoveries), spacing tokens `--s1` to
`--s7`, tabular figures and a single type scale, all in `app.css`. No framework, no external font, no
image dependency: the page renders from `index.html`, `app.css`, `app.js` and the generated `data.js`.
