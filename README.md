# Token launch radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/deegung01/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/deegung01/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Token Radar reads a sealed DefiLlama snapshot (the included `as_of` 2026-11-14 pull) and answers one question: which pre-token protocol is worth farming next. It filters out protocols already carrying a token, scores every qualifying pre-token protocol by an effort-adjusted implied airdrop value, and writes four artifacts — `board.json`, `data.js`, a static `dashboard/`, and the `dossier.json` the make.fun judge reads. No private funding, points, allocation, or launch-date data is claimed; every number is reproducible from the snapshot's ten protocol fields.

## How the board is ranked

`lib/model.ts` computes, per protocol:

```
implied = max(1, round(
  TVL × 0.12 × growth × age × category × chain
))
opportunity_score = max(1, round((implied / effort) / 100000))
```

- `0.12` is `tvl_capture_rate`; `TVL` is the row's `tvl_usd`, and the base is floored at $1.
- `growth = 1 + (clamp(change_7d, -50, 100) / 100) × 0.35`.
- `age` from `listed_at` (null ⇒ 365 days): `<30` ⇒ 0.76, `<120` ⇒ 1.20, `<540` ⇒ 1.14, `<1095` ⇒ 1.02, else 0.88.
- `category`: chain/AI 1.16, derivatives 1.12, DEX/lending/yield 1.08, RWA/stablecoin/payments 1.04, risk curator/allocator 0.96, else 1.
- `chain = 1 + min((chains − 1) × 0.035, 0.14)`.
- The watchlist is a coverage floor, not a value factor: being on it never multiplies the value.
- `effort` starts at 1.7 and adds a category term, `0.14` per extra chain (capped at 4), `+0.25` under 120 days, and `+0.2` under $20M TVL.

`implied_value_usd` is an integer. Rows sort by `implied_value_usd` descending (ties: opportunity score, then slug), and `boardIssue` enforces contiguous ranks and the ordering. Token-bearing protocols — any of `mcap_usd`, `gecko_id`, `symbol` present — are excluded from the board and set aside in the live set instead.

## Coverage

The watchlist is the floor, not the ceiling. Every board includes all 40 watchlist protocols plus every qualifying pre-token protocol discovered in the snapshot, for 196 rows (156 of them early, non-watchlist finds). Protocols that already have live tokens are not ranked; the top 30 by market cap are preserved in `radar.live` for context.

## Farm plans

Each row carries exactly seven concrete steps, and every step ends with an explicit `Cost:` and `Time:` — deposit size, gas, weekly cadence, and lock duration are all named. Each row also has a thesis that names its value drivers (7-day TVL change, listed history, chain footprint, category) and a risks list tailored to the protocol's category, age, and chain count.

## Dashboard

`dashboard/` is a static page that makes no network requests; it loads the generated `../data.js`. It provides summary cards, text search, category and chain filters, a watchlist-only toggle, sortable columns, pre-token and live-token views, a model sandbox, CSV export, and a per-protocol detail panel showing the model breakdown and the full farm plan.

## Files

- `main.ts` — Node 22 entrypoint: parse snapshot, build radar, validate, write outputs.
- `lib/model.ts` — the model above, board builder, live set, snapshot parser, and gate checks.
- `dashboard/` — static HTML/CSS/JS page rendered from `data.js`.
- `vendor/makefun-board.ts` — vendored dossier builder (`makefun/dossier/v1`).
- `out/` — generated artifacts: `board.json`, `data.js`, `dashboard/`, `screenshots/`, `dossier.json`.

Run locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>`

MIT (see LICENSE).
