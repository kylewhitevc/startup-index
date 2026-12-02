# Methodology

**Version:** 1.0.0 · **Updated:** 2026-12-01 · implemented in [`src/score.js`](../src/score.js)

This document is the specification. If the code and this document disagree, the code is wrong.

## Principles

1. **Unmeasured is not zero.** A signal is a number or `null`. Null signals leave the denominator. Missing data reduces *coverage*, never the score.
2. **Every point is traceable.** Each sub-metric records the value it saw, the points it awarded and the maximum available. A card shows all of it.
3. **Weights are public and fixed.** Changing a weight or threshold requires a version bump and a changelog entry below.
4. **No price, market cap or TVL.** Shipped work and deployed code are the question. Price data would turn a due-diligence index into investment advice.
5. **Same inputs, same output.** Scoring is deterministic; the feed is regenerated from stored snapshots, so any past week can be reproduced exactly.

## Axes and weights

| Axis | Weight | Question |
| --- | ---: | --- |
| Founder history | 25 | Has this team shipped before, and how did it end? |
| Shipped work | 30 | Is there something users can actually use, and did it move this quarter? |
| Code activity | 25 | Is the team writing code in the open, and is more than one person doing it? |
| Onchain substance | 20 | Is there a deployed program on Solana, and is it being used now? |

## Sub-metrics

Points are `max × ratio`. A row marked *null when* is excluded from the axis denominator in that case.

### Founder history — 25 points

| Signal | Max | Scoring | Null when |
| --- | ---: | --- | --- |
| Prior projects | 10 | 0 → 0, 1 → 0.5, 2+ → 1.0 | no founder on record |
| Prior outcomes | 8 | any prior `acquired`/`live` → 1.0, otherwise 0.3 | no priors to judge |
| Founder on record | 7 | any named founder → 1.0 | none |

Prior outcomes are editorial. `acquired` and `live` count positive; `shut_down` scores 0.3 rather than 0, because a business that ended is not the same fact as one that never existed. `unknown` is not counted as positive.

### Shipped work — 30 points

| Signal | Max | Scoring | Null when |
| --- | ---: | --- | --- |
| Releases in prior 90 days | 12 | 0 → 0, 1 → 0.4, 2 → 0.7, 3+ → 1.0 | GitHub unreachable |
| Days since last release | 8 | ≤14 → 1.0, ≤45 → 0.7, ≤90 → 0.4, >90 → 0.1 | no release found |
| Programs active in 90 days | 6 | 0 → 0, 1 → 0.7, 2+ → 1.0 | no program address in registry |
| Product site reachable | 4 | 200/3xx → 1.0, explicit 404/410 → 0 | blocked, rate-limited or DNS failure |

Site failures are deliberately conservative. Only an explicit `404`/`410` is scored as down; anything else the indexer cannot explain is recorded as unknown in provenance. A false outage claim about a real company is worse than a missing data point.

### Code activity — 25 points

| Signal | Max | Scoring | Null when |
| --- | ---: | --- | --- |
| Commits in prior 90 days | 10 | 0 → 0, <20 → 0.2, <100 → 0.5, <500 → 0.8, 500+ → 1.0 | GitHub unreachable, or no product repo |
| Contributors in prior 90 days | 8 | 0 → 0, 1 → 0.4, 2–4 → 0.7, 5+ → 1.0 | same |
| Active repositories | 4 | active / total (a repo is active if it has a commit in the window) | no repos sampled |
| No archived repositories | 3 | 0 archived → 1.0, 1 → 0.5, 2+ → 0 | no repos sampled |

Repositories are the top N by push date (default 3), excluding forks and repos under 64 KB. Stub repos — `.github` pages, rehearsal sandboxes — are not the product, and counting them as "the team stopped shipping" is a false statement about a real team. When no product repository survives the filter, the whole axis is unmeasured and the card says `no product repository found in <org>`.

### Onchain substance — 20 points

| Signal | Max | Scoring | Null when |
| --- | ---: | --- | --- |
| Verified programs | 8 | 0 → 0, 1 → 0.6, 2+ → 1.0 | no program address in registry |
| Program touched in 14 days | 7 | ≤14 → 1.0, ≤45 → 0.6, ≤90 → 0.3, >90 → 0 | no activity data |
| Sampled recent transactions | 5 | 0 → 0, <100 → 0.3, <1,000 → 0.6, 1,000 → 1.0 | no program address |

**Verified** means the address exists on mainnet, `executable` is true, and the account owner is a BPF loader. `npm run verify` performs this check and stores the result in `data/verified-programs.json`; a stale confirmation is preferred over a fresh network error.

Transaction counts come from `getSignaturesForAddress` with `limit: 1000` — an activity proxy, not a volume figure.

## Aggregation

```
axis.ratio      = Σ points / Σ max        (over measurable sub-metrics only)
axis.possible   = Σ max                   (over measurable sub-metrics only)
score           = 100 × Σ(weight × axis.ratio) / Σ(weight : axis.possible > 0)
coverage        = Σ(weight : axis.possible > 0)
```

Score is `null` when every axis is unmeasured.

## Grades and confidence

| Grade | Score |
| --- | --- |
| A | ≥ 80 |
| B | 65–79.9 |
| C | 50–64.9 |
| D | < 50 |

| Confidence | Coverage |
| --- | --- |
| high | ≥ 85% |
| medium | 60–84% |
| low | < 60% |

A grade is never shown without its coverage. A 90 at 50% coverage is a different claim from a 90 at 100%.

## Weekly feed classification

Computed by diffing two snapshots. Precedence: `regressed` → `shipped` → `stalled` → `quiet`; `new` when no previous snapshot exists.

| Status | Condition |
| --- | --- |
| regressed | lost program verification, newly archived repo, site went from up to down, or ≥25 fewer commits |
| shipped | ≥1 new release, more active programs, or ≥25 more commits |
| stalled | no commits now but some before, or ≥60 days since the last release |
| quiet | none of the above |
| new | first observation |

## Versioning

`MAJOR` for a change to axes or weights, `MINOR` for thresholds or new sub-metrics, `PATCH` for wording. The version is stored in every snapshot and rendered on every card, so an old card always explains itself.

## Changelog

| Version | Date | Change |
| --- | --- | --- |
| 1.0.0 | 2026-12-01 | Initial specification: four axes, coverage rule, five feed states. |
