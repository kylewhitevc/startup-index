# Contributing

The index is only as good as its registry and its corrections. Two ways to help, both small.

## Add a project

Append an entry to `data/registry.json`:

```json
{
  "id": "example",
  "name": "Example",
  "ticker": "EXM",
  "category": "infrastructure",
  "site": "https://example.com",
  "github": { "org": "example-org" },
  "programs": ["<base58 program id>"],
  "founders": []
}
```

Then:

```bash
npm run verify                      # confirms each program address on mainnet
node src/cli.js index --source live --projects example
```

`id` must be lowercase, unique, and stable — it is the URL of the project's page and the key of every snapshot. Do not rename an existing `id`.

**On program addresses:** only include an address you can point to in the project's own documentation. `npm run verify` will reject one that does not resolve to an executable program, and a wrong address is worse than no address — it turns into a false claim on a public page.

**On founders:** the `source` field is required in spirit. Public interviews, a company page, a filing. If you cannot name where it came from, leave the founder out. A missing founder lowers coverage, which is visible and honest; a wrong founder is neither.

## Correct a record

If a card says something untrue about your project, open an issue with the snapshot date and the line. Corrections are applied to the registry or the collector and the snapshot is rebuilt. Records are never edited in place to hide an error — the history is the product.

## Code

- No runtime dependencies. Keep it that way; `package.json` has no `dependencies` block and should not gain one.
- `node --test` must pass.
- Every new signal needs a sub-metric entry in `src/score.js` **and** a row in `docs/METHODOLOGY.md`, or it does not ship.
- A change to weights or thresholds is a `MAJOR` version bump plus a changelog line. Scores are quoted publicly; they cannot move silently.

## What is out of scope

Price, market cap, TVL and follower counts. This index measures whether a team ships. Adding market data would turn a due-diligence record into something that looks like investment advice, which is not what it is for.
