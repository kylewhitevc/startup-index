import test from "node:test";
import assert from "node:assert/strict";

import { classify, buildFeed } from "../src/feed.js";
import { buildBrief } from "../src/brief.js";
import { scoreObservation } from "../src/score.js";
import { loadRegistry, selectProjects, founderBlock } from "../src/lib/registry.js";
import { makeObservation, summarizing } from "../src/lib/observation.js";

const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

function observation({
  id = "demo",
  releases = 1,
  commits = 100,
  programs = [{ verified: true, recentSignatures: 10, activityWithin90d: true, lastActivityAt: daysAgo(2) }],
  archived = 0,
  siteUp = true,
  daysSinceRelease = 5,
} = {}) {
  const obs = makeObservation({
    project: { id, name: id.toUpperCase(), ticker: null, category: "infrastructure", site: null, org: null, founders: [] },
    date: "2026-12-01",
    source: "fixtures",
    sample: true,
  });
  obs.code.ok = true;
  obs.code.totals = {
    stars: 0,
    commits90d: commits,
    contributors90d: 2,
    releases90d: releases,
    totalRepos: 1,
    activeRepos: 1,
    archivedRepos: archived,
  };
  obs.shipped.latestReleaseAt = daysAgo(daysSinceRelease);
  obs.shipped.siteUp = siteUp;
  obs.programs = programs;
  return summarizing(obs);
}

test("a new release makes the week count as shipped", () => {
  const result = classify(observation({ releases: 1 }), observation({ releases: 2 }), 60, 60);
  assert.equal(result.status, "shipped");
  assert.match(result.changes.map((c) => c.text).join(" "), /new release/);
});

test("losing program verification outranks any shipment", () => {
  const result = classify(
    observation({ releases: 1, programs: [{ verified: true, recentSignatures: 5, activityWithin90d: true, lastActivityAt: daysAgo(1) }] }),
    observation({ releases: 3, programs: [{ verified: false, recentSignatures: 5, activityWithin90d: true, lastActivityAt: daysAgo(1) }] }),
    60,
    60
  );
  assert.equal(result.status, "regressed");
  assert.match(result.regressions.map((r) => r.text).join(" "), /verification/);
});

test("a quiet project with an old release is stalled, not quiet", () => {
  const result = classify(observation({ commits: 0, releases: 0, daysSinceRelease: 71 }), observation({ commits: 0, releases: 0, daysSinceRelease: 72 }), 55, 55);
  assert.equal(result.status, "stalled");
});

test("the first observation of a project is new", () => {
  assert.equal(classify(null, observation(), null, 60).status, "new");
});

test("the brief keeps the appendix out of the public sample", () => {
  const previous = new Map([["demo", observation({ releases: 1 })]]);
  const current = new Map([["demo", observation({ releases: 3 })]]);
  const scores = new Map([["demo", scoreObservation(current.get("demo"))]]);
  const previousScores = new Map([["demo", scoreObservation(previous.get("demo"))]]);

  const brief = buildBrief({
    source: "fixtures",
    sample: true,
    from: "2026-11-24",
    to: "2026-12-01",
    current,
    previous,
    scores,
    previousScores,
  });

  assert.ok(brief.markdown.includes("## Appendix"), "the paid file carries the full table");
  assert.ok(!brief.publicMarkdown.includes("## Appendix"), "the public sample withholds it");
  assert.equal(brief.json.counts.shipped, 1);
  assert.equal(brief.json.projects.length, 1);
});

test("the weekly feed groups every project exactly once", () => {
  const previous = new Map([["demo", observation({ releases: 1 })]]);
  const current = new Map([["demo", observation({ releases: 2 })]]);
  const scores = new Map([["demo", scoreObservation(current.get("demo"))]]);
  const previousScores = new Map([["demo", scoreObservation(previous.get("demo"))]]);

  const feed = buildFeed({ source: "fixtures", sample: true, currentDate: "2026-12-01", previousDate: "2026-11-24", current, previous, scores, previousScores });
  const grouped = Object.values(feed.json.counts).reduce((a, b) => a + b, 0);
  assert.equal(grouped, feed.json.projects.length);
});

test("the registry rejects unknown ids and flattens founder history", () => {
  const registry = loadRegistry();
  assert.ok(registry.projects.length > 0);
  assert.throws(() => selectProjects(registry, { ids: ["does-not-exist"] }), /Unknown project id/);

  const jupiter = registry.projects.find((project) => project.id === "jupiter");
  const founder = founderBlock(jupiter);
  assert.equal(founder.known, true);
  assert.ok(founder.priors.some((prior) => prior.name === "Mercurial Finance"));
});
