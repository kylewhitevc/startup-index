# Grant application — Startup Index

**Ask:** $40,000 over six months, in three milestone-based tranches.
**Route:** Solana Foundation standard grant for a public good. The paid subscription layer is explicitly **outside** the funded scope — if the Foundation prefers a single instrument, this becomes a convertible grant with the same milestones.
**Alignment:** Solana Request for Startups #10, *Discovery and trading for onchain startup fundraising* (Adam Bergeman, Star.fun).

---

## 1. What this is

Startup Index publishes a weekly, reproducible record of what Solana startups actually ship: founder history, releases and commits, repository health, and whether the program addresses in their documentation resolve to executable programs on mainnet.

As of this application the repository contains a working indexer, a published scoring method with a compliance test suite, a weekly diff, a per-project research card, and a public JSON API — all zero-dependency, all runnable offline from a stored dataset. It is not a prototype of an idea; it is a small working system that needs to be widened.

The Request for Startups asks for discovery and trading tools that "surface more than a social feed", built around "founder history, shipped work, repository activity, and other evidence about a startup". That is the spec this implements, minus the trading.

## 2. Public good

The Foundation's test is a significant open-source contribution **or** a meaningful free community offering. This is deliberately both:

- **Free, public, no login:** the weekly diff, every project card, and the JSON API. The output is the public good; it is not held behind the subscription.
- **Reusable:** anyone can fork the method, run it against their own registry of projects, or build a different product on the snapshots. The dataset is licensed CC BY 4.0 and the code MIT, so reuse is permitted rather than merely tolerated.
- **Corrective by design:** the index publishes its own gaps. Coverage is printed on every card, and "unmeasured" is never scored as zero. A reader can tell what the index knows from what it is inferring, which is the difference between a data source and an opinion.
- **Who benefits:** founders preparing to raise (they can see what the record says before an investor does), investors doing first-pass diligence, ecosystem teams measuring a cohort, and researchers who currently rebuild this by hand.

The failure mode this replaces is real and specific: a token chart, a Discord, and a founder's own claims. Nothing in the current toolchain tells an investor that a project's program address no longer resolves, or that its last release was 71 days ago.

## 3. Open source

- Code: MIT (`LICENSE`). Dataset: CC BY 4.0 (`LICENSE-DATA`).
- Zero runtime dependencies; the whole pipeline runs on Node's standard library. This is a deliberate constraint so that the tool survives its maintainer — a grant-funded tool that cannot be installed in three years is not a public good.
- `node --test` covers the coverage rule, grading bands, feed classification and the paywall boundary. CI builds the site on every push and fails if any artifact is missing.
- `docs/METHODOLOGY.md` is the specification, versioned independently of the code. Weights cannot change silently; a change is a major version bump plus a changelog line, because scores are quoted publicly.
- `CONTRIBUTING.md` makes adding a project a one-file pull request.

Everything a reviewer needs to reproduce the published numbers is in the repository: the snapshots, the scoring code, and the run date on every card.

## 4. Only possible on Solana

Two of the four axes are chain-agnostic (GitHub activity, founder history). The third is not, and it is the one that makes the product credible:

**Program verification is a one-call primitive on Solana.** A program account exposes `executable` and an owner that must be a BPF loader. That makes "this team's deployed program is real, and it was touched nine days ago" a verifiable statement, not a claim taken on trust — and it can be checked against public RPC with no indexer, no archive node and no paid data vendor. The same check elsewhere is either impossible at this cost or means something different.

**The subject matter is Solana-native.** Onchain fundraising by early-stage startups is a category the ecosystem created; the Request for Startups itself names it. An index of "startup tokens" is an index of a Solana phenomenon.

**Cadence is affordable here.** Sub-second finality and negligible transaction cost mean the shipped-work feed can be recomputed continuously for cents. On a chain where reading state is expensive, this product is a monthly report; here it is a weekly publication.

**Honest limitation, stated plainly:** a determined team could port the GitHub half to another chain in a week. What does not port is the join — code activity bound to verified onchain programs, at this cost, for this category of company. If the Foundation judges the join insufficient, that is a fair reading and worth raising on the diligence call; the answer is milestone 2, which makes the onchain half deeper (program upgrade history, authority changes, instruction mix) rather than broader.

## 5. Clear use of funds

$40,000 over six months, weighted toward the two things that make the dataset trustworthy: coverage and history. At a blended $95/hour this is roughly 420 hours — about 0.4 FTE of engineering plus data operations.

### Milestone 1 — Coverage (months 1–2) · $12,000

| Deliverable | Acceptance criteria |
| --- | --- |
| Registry expanded to 40 Solana projects | 40 entries in `data/registry.json`, each with org, site and at least one program address where the project has one |
| Multi-org support | A project can bind several GitHub orgs; the Drift case (code not in its namesake org) resolves instead of reading as inactive |
| Founder records for 60% of the registry | Each record carries a `source` string; the card renders it |
| Twice-weekly collection running | Two snapshots per week committed to `data/snapshots/live/` |

**Measured by:** median coverage across the index rising from 75% to ≥85%, reported on the public index page.

### Milestone 2 — Depth (months 3–4) · $14,000

| Deliverable | Acceptance criteria |
| --- | --- |
| Program history, not just presence | Upgrade authority and upgrade count added per program; methodology bumped to v1.1 with a public changelog entry |
| Corrections workflow | A public log of every correction, with the snapshot it applies to; no silent edits |
| Public API with keys | Documented endpoints, rate limits, and a key request form; no paywall on reads |
| Ten documented external reuses | Ten named consumers (forks, API keys, or citations) listed in the repo |

### Milestone 3 — Durability (months 5–6) · $14,000

| Deliverable | Acceptance criteria |
| --- | --- |
| Six months of backfilled weekly history | Every week present in `data/feed/`, each regenerable from its snapshots |
| Methodology v1.2 via public RFC | An open issue with a comment period, and a changelog entry citing it |
| Reproducibility pack | A single command that rebuilds every published artifact from the committed dataset, verified in CI |
| Handover documentation | A new maintainer can add a project and publish a week without asking a question |

### What the grant does not fund

The paid brief and its distribution. That is the commercial layer, built on the same snapshots, and it is what makes the public good survive after the grant ends. Keeping the two scopes separate is deliberate: the grant buys the dataset's quality, not the business.

## 6. What already exists

Built before applying, and checkable in the repository:

- Working indexer, two data sources (live and synthetic), deterministic scoring, weekly diff, research cards, static site and JSON API.
- **Six of six** registered program addresses confirmed on Solana mainnet as executable programs; one previously listed address was removed after verification rejected it.
- Five projects indexed live from the real GitHub API and mainnet RPC, with a documented coverage gap where a project's code is not in its registered org.
- Test suite, CI, methodology specification, contribution guide, two licences, and a public corrections policy in the contributing guide.

## 7. Risks

| Risk | Mitigation |
| --- | --- |
| Founder data is editorial and thin | Every card discloses it; coverage makes the gap measurable; milestone 1 funds the fix |
| Public scores annoy the projects scored | Evidence table on every card, correction path, no score for sale — stated in the README |
| GitHub API rate limits cap collection | Collection is cached and degrades to lower coverage, never to a wrong number; a token raises the ceiling |
| A single maintainer | Zero dependencies, one-command reproducibility, and handover docs in milestone 3 |
| The category is small today | The registry is cheap to extend; the method applies to any project with a repo and a program |

## 8. Team

⟨Name⟩ — ⟨one line on relevant background: data engineering, research, or Solana. Keep it factual; the reviewers check.⟩

Contact: ⟨email⟩ · ⟨X handle⟩ · https://github.com/kylewhitevc

## 9. What gets published either way

The weekly diff and the cards do not depend on this grant. If it is declined, the index keeps publishing at its current width, and the milestones above become a slower roadmap. The grant buys speed and rigour, not existence — which is the right relationship between a grant and a public good.
