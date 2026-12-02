import { readJson, p, daysAgoISO, daysBetween, today } from "../lib/io.js";
import { makeObservation, prove, summarizing } from "../lib/observation.js";

/**
 * Synthetic source. Produces the same snapshot shape as the live collectors so
 * that `demo`, the cards and the weekly feed work with no network access.
 * Every observation it returns is marked sample: true.
 */
export function loadFixtures(file = p("data/fixtures.json")) {
  const raw = readJson(file);
  if (!raw) throw new Error(`Fixtures not found: ${file}`);
  if (!raw._fields) throw new Error("Fixtures are missing the _fields schema");
  if (!raw.weeks) throw new Error("Fixtures are missing a weeks map");
  return raw;
}

export function fixtureDates(fixtures) {
  return Object.keys(fixtures.weeks).sort();
}

/** Returns null when the project does not appear in that week (a new listing). */
export function collectFixture({ project, date, fixtures }) {
  const week = fixtures.weeks[date];
  if (!week) throw new Error(`No fixture week for ${date}. Available: ${Object.keys(fixtures.weeks).join(", ")}`);
  const row = week[project.id];
  if (!row) return null;

  const f = Object.fromEntries(fixtures._fields.map((key, i) => [key, row[i] ?? null]));
  const obs = makeObservation({ project, date, source: "fixtures", sample: true });

  obs.code.ok = true;
  obs.code.repos = [];
  obs.code.totals = {
    stars: null,
    commits90d: f.commits90d,
    contributors90d: f.contributors90d,
    releases90d: f.releases90d,
    totalRepos: null,
    activeRepos: f.commits90d > 0 ? 1 : 0,
    archivedRepos: null,
  };
  prove(obs, "code", "fixtures", true, "synthetic totals; per-repo detail not collected");

  const releaseNames = fixtures._releaseNames?.[project.id] ?? [];
  obs.shipped.latestRelease = releaseNames.length ? releaseNames[releaseNames.length - 1] : null;
  obs.shipped.latestReleaseAt = f.daysSinceRelease == null ? null : daysAgoISO(f.daysSinceRelease);
  obs.shipped.siteUp = f.siteUp === 1 ? true : f.siteUp === 0 ? false : null;

  obs.programs = [
    {
      address: `sample-${project.id}`,
      verified: f.programVerified === 1,
      exists: f.programVerified === 1,
      executable: f.programVerified === 1,
      owner: f.programVerified === 1 ? "BPFLoaderUpgradeab1e11111111111111111111111" : null,
      recentSignatures: f.signaturesSampled,
      activityWithin90d: f.daysSinceActivity != null && f.daysSinceActivity <= 90,
      lastActivityAt: f.daysSinceActivity == null ? null : daysAgoISO(f.daysSinceActivity),
      error: null,
    },
  ];
  prove(obs, "programs", "fixtures", true, "synthetic program activity");

  return summarizing(obs);
}

/** Age of an observation in days, used to warn about stale indexes. */
export function ageInDays(obs) {
  return daysBetween(obs.date, today());
}
