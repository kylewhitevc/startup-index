# Startup Index

An open index of Solana startups for the people who have to evaluate them: **founder history, shipped work, repository activity, and verified onchain programs**, scored on a published method, with a weekly diff of what actually shipped.

This is the answer to request 10 of Solana's *Request for Startups* — "help investors evaluate the teams behind early-stage startup tokens" — built as a public good rather than a pitch deck: open source, open dataset, reproducible scores.

```bash
npm run demo     # index two fixture weeks, build the feed, cards and site
npm run serve    # http://localhost:4173
```

No dependencies. Node 20+. Nothing to install.

Live: https://startup-index-u116fy-preview.freebuff.site · MIT licensed code, CC BY 4.0 dataset.

---

## The problem it solves

A social feed tells you a token is up. It does not tell you that the founder shipped and sold a company before, that the repo has had three contributors and no release in 71 days, or that the program address in the docs is a real executable program on mainnet — or that it isn't.

Every card in this index answers those four questions, and every number on it traces to a snapshot file you can read.

## The one design rule

**Unmeasured is not zero.**

Each signal is either a number or `null`. A `null` signal is removed from the denominator, so missing data lowers *coverage*, never the score. A project with no founder on record reports `coverage 75%` rather than being punished for data this index does not have.

That rule is why the tool can be published about real companies without defaming them. Two concrete consequences:

- `drift-labs` has only two public repositories, both stubs. Drift is reported as **"no product repository found"** — a 75% coverage card — not as a team with zero commits. The code lives elsewhere; that is a different fact.
- Site reachability only counts as "down" on an explicit `404`/`410`. Blocks, rate limits and DNS failures from the indexer's machine return unknown, because "this company's site is dead" is not a claim to make from one blocked request.

## Commands

| Command | What it does |
| --- | --- |
| `npm run demo` | Index both fixture weeks → feed → cards → site. Fully offline. |
| `npm run index` | Index fixtures for the latest week. |
| `npm run index:live` | Collect real data from the GitHub API and Solana mainnet RPC. |
| `npm run feed` | Rebuild the weekly shipped-work diff from stored snapshots. |
| `npm run cards` | Write one research card per project to `data/cards/<source>/`. |
| `npm run brief` | Build the sellable period brief → `data/briefs/<source>/<to>.md`. |
| `npm test` | Coverage rule, grading bands, feed classification, paywall boundary. |
| `npm run deploy:check` | Refuse to publish a build made from the synthetic dataset. |
| `npm run build` | Cards + feed + static site into `site/`. |
| `npm run serve` | Serve the built site on `0.0.0.0:4173`. |
| `npm run verify` | Confirm every registry program address exists and is executable on chain. |
| `npm run list` | Print the registry. |

Useful flags:

```bash
node src/cli.js index --source live --projects jupiter,kamino --max-repos 2
node src/cli.js index --source live --limit 4 --refresh
node src/cli.js build --source live --out site-live
node src/cli.js feed --from 2026-11-24 --to 2026-12-01
node src/cli.js serve --port 8080
```

## Outputs

```
data/
  registry.json              editorial layer: projects, orgs, programs, founders
  fixtures.json              clearly-labelled synthetic dataset (demo only)
  verified-programs.json     last on-chain confirmation per program address
  snapshots/<source>/<date>/ one JSON per project per week
  cards/<source>/<id>.md     the research card
  feed/<source>/<week>.md    the weekly shipped-work feed
site/
  index.html                 leaderboard
  p/<id>.html                one page per project
  feed/index.html            latest week
  api/                       index.json, methodology.json, feed.json, p/<id>.json
```

Snapshots, cards and feeds are the dataset and belong in version control. `site/` is generated and ignored.

## How the score works

Four axes, fixed weights: founder history 25, shipped work 30, code activity 25, onchain substance 20. Full specification, thresholds and change policy: [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).

Every card also lists **what would raise this score** — the specific signals still on the table, with points attached — and **coverage gaps**, naming which axis is unmeasured and why.

## Adding a project

Append to `data/registry.json`:

```json
{
  "id": "example",
  "name": "Example",
  "ticker": "EXM",
  "category": "infrastructure",
  "site": "https://example.com",
  "github": { "org": "example-org" },
  "programs": ["<base58 program id>"],
  "founders": [
    { "name": "A. Founder", "role": "co-founder", "prior": [{ "name": "Old Co", "status": "acquired", "year": 2021 }], "source": "public interviews" }
  ]
}
```

Then `npm run verify` (program addresses) and `npm run index:live`.

Founder records carry a `source` string because they are editorial, not machine-derived. They are the one thing here that a public API cannot supply, and the card says so.

## Honest limitations

- **Founder history is hand-maintained.** It is the highest-weight axis and the thinnest dataset. Cards label it as such rather than implying automated coverage.
- **One GitHub org per project.** Drift's case shows the failure mode; the registry needs an `orgs: []` list rather than a single `org`.
- **Commit counts are default-branch, single-page (≤100) and 90-day.** A monorepo with squash merges will read low. The 100-commit cap is marked with a `+`.
- **`getSignaturesForAddress` samples at most 1,000 recent signatures** per program. It is an activity proxy, not a volume figure.
- **No token price, market cap or TVL anywhere.** Deliberate: this index is about whether a team ships, and price data would let the score drift into investment advice.
- **Anonymous GitHub API access is 60 requests/hour** — enough for about four projects per run. Set `GITHUB_TOKEN` for a full registry. Rate-limited runs degrade to lower coverage instead of failing.
- **`data/fixtures.json` is synthetic.** Every artifact built from it is stamped `SAMPLE DATA` in the card, the feed and the site header.

## Grant readiness

Written against the Solana Foundation's four published criteria — public good, open source, only possible on Solana, clear use of funds:

- [`docs/GRANT.md`](docs/GRANT.md) — the case, three milestones with acceptance criteria, a $40k budget, risks, and an honest section on where the Solana-specificity argument is weak.
- Repo evidence a reviewer can check: 13 tests (`npm test`), CI that fails on a missing artifact, two licences, methodology spec, contribution guide.
- `npm run deploy:check` blocks publishing the fixture dataset, because invented numbers next to real company names would end the project.

## Commercial

The score is not for sale; the research is. Ten seats at **$499/mo** ($4,500/yr) is $5,000 MRR. `npm run brief` produces the artifact a fund pays for: movers, regressions, coverage debt, one deep dive, and a full appendix — generated from snapshots, so every number is reproducible. The public sample at `/brief/index.html` withholds the appendix.

Pricing is anchored on what this audience already pays: Token Terminal $350, Messari/Blockworks Pro $375, Glassnode Professional $584+, CryptoQuant Premium $799. The distribution plan, ICP and outreach copy are not published here.

**The integrity rule:** no project can pay to change a score. Payment buys research, history and API access — never placement.

## Why this exists

Solana's Request for Startups (9 November 2026) names eleven ideas and points builders at the Solana Builder Program for grants and support once there is "something to show". This repository is that something: an open dataset, an open method, and a weekly publication that costs almost nothing to keep running, in the shape the Solana Foundation funds — a public good with a commercial layer on top.

MIT licensed code, CC BY 4.0 dataset. The dataset is the point; fork it, mirror it, publish your own week.

## Environment

| Variable | Purpose |
| --- | --- |
| `GITHUB_TOKEN` | Raises the GitHub API limit. Optional but expected for the full registry. |
| `SOLANA_RPC_URL` | Custom RPC endpoint. Defaults to `https://api.mainnet-beta.solana.com`. |
