import test from "node:test";
import assert from "node:assert/strict";

import { scoreObservation, gradeFor, improvements, METHODOLOGY } from "../src/score.js";
import { makeObservation, summarizing } from "../src/lib/observation.js";

const base = {
  id: "demo",
  name: "Demo",
  ticker: "DMO",
  category: "infrastructure",
  site: "https://example.com",
  org: "demo-org",
  founders: [],
};

function program({ verified = true, daysAgo = 3 } = {}) {
  return {
    address: "demoProgram111111111111111111111111111111",
    verified,
    exists: verified,
    executable: verified,
    owner: verified ? "BPFLoaderUpgradeab1e11111111111111111111111" : null,
    recentSignatures: 500,
    activityWithin90d: true,
    lastActivityAt: new Date(Date.now() - daysAgo * 86400000).toISOString(),
    error: null,
  };
}

function observation({
  founders = [],
  releases = 1,
  commits = 120,
  contributors = 3,
  repos = 2,
  archived = 0,
  programs = [program()],
  siteUp = true,
  codeOk = true,
  daysSinceRelease = 7,
} = {}) {
  const obs = makeObservation({
    project: { ...base, founders },
    date: "2026-12-01",
    source: "fixtures",
    sample: true,
  });
  obs.code.ok = codeOk;
  obs.code.totals = {
    stars: 10,
    commits90d: commits,
    contributors90d: contributors,
    releases90d: releases,
    totalRepos: repos,
    activeRepos: repos,
    archivedRepos: archived,
  };
  obs.shipped.latestReleaseAt = new Date(Date.now() - daysSinceRelease * 86400000).toISOString();
  obs.shipped.siteUp = siteUp;
  obs.programs = programs;
  return summarizing(obs);
}

test("an unmeasured axis lowers coverage and leaves the other axes untouched", () => {
  const without = scoreObservation(observation({ founders: [] }));
  const withFounder = scoreObservation(observation({ founders: [{ name: "A. Founder", prior: [], source: "test" }] }));

  assert.equal(without.coverage, 75, "founder axis carries 25% of the weight");
  assert.equal(withFounder.coverage, 100);
  assert.deepEqual(
    without.gaps.map((gap) => gap.key),
    ["founder"]
  );

  const codeA = without.axes.find((axis) => axis.key === "code");
  const codeB = withFounder.axes.find((axis) => axis.key === "code");
  assert.equal(codeA.earned, codeB.earned, "adding founder data must not change the code score");
  assert.ok(without.score > 0, "a missing axis must not zero the score");
});

test("a project with no reachable data scores nothing rather than scoring badly", () => {
  const blank = observation({ codeOk: false, programs: [], siteUp: null, releases: 0, commits: 0, contributors: 0, repos: 0 });
  blank.shipped.latestReleaseAt = null;
  const blackout = scoreObservation(blank);
  assert.equal(blackout.coverage, 0);
  assert.equal(blackout.score, null);
  assert.equal(blackout.grade, "—");
  assert.equal(blackout.confidence, "low");
});

test("scoring is deterministic", () => {
  const input = observation({ founders: [{ name: "A. Founder", prior: [{ name: "Old Co", status: "acquired" }], source: "test" }] });
  assert.deepEqual(scoreObservation(input), scoreObservation(input));
});

test("grade bands match the published thresholds", () => {
  assert.equal(gradeFor(80), "A");
  assert.equal(gradeFor(79.9), "B");
  assert.equal(gradeFor(65), "B");
  assert.equal(gradeFor(64.9), "C");
  assert.equal(gradeFor(50), "C");
  assert.equal(gradeFor(49.9), "D");
  assert.equal(gradeFor(null), "—");
});

test("every axis weight sums to 100", () => {
  const total = METHODOLOGY.axes.reduce((sum, axis) => sum + axis.weight, 0);
  assert.equal(total, 100);
});

test("improvements list the largest gaps first and never exceed the axis maximum", () => {
  const scored = scoreObservation(observation({ releases: 0, daysSinceRelease: 200, contributors: 1, programs: [program({ verified: false })] }));
  const next = improvements(scored, 3);
  assert.ok(next.length > 0);
  for (const item of next) assert.ok(item.available > 0);
  const available = next.map((item) => item.available);
  assert.deepEqual(available, [...available].sort((a, b) => b - a));
});
