import { daysBetween, today } from "./lib/io.js";

const clamp = (n) => Math.max(0, Math.min(1, n));
const round = (n, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

/**
 * Methodology v1.0.0. Weights are fixed and published; changing them requires a
 * version bump and a note in the public changelog (docs/METHODOLOGY.md).
 *
 * A sub-metric measures either a number or null. Null means "not measured", and
 * unmeasured sub-metrics are removed from the denominator instead of scoring
 * zero, so missing data lowers coverage rather than the score.
 */
export const METHODOLOGY = {
  version: "1.0.0",
  updated: "2026-12-01",
  windows: { codeActivityDays: 90, programActivityDays: 90, releaseRecencyDays: 90 },
  axes: [
    {
      key: "founder",
      label: "Founder history",
      weight: 25,
      question: "Has this team shipped before, and how did it end?",
      subs: [
        {
          key: "priors",
          label: "Prior projects",
          max: 10,
          measure: (m) =>
            m.priorProjects === null
              ? null
              : { value: m.priorProjects, ratio: m.priorProjects <= 0 ? 0 : m.priorProjects === 1 ? 0.5 : 1 },
        },
        {
          key: "outcomes",
          label: "Prior outcomes",
          max: 8,
          measure: (m) =>
            m.priorProjects ? { value: m.priorGood ? "positive" : "none positive", ratio: m.priorGood ? 1 : 0.3 } : null,
        },
        {
          key: "identity",
          label: "Founder on record",
          max: 7,
          measure: (m) => (m.founderKnown ? { value: `${m.founderCount} named`, ratio: 1 } : null),
        },
      ],
    },
    {
      key: "shipped",
      label: "Shipped work",
      weight: 30,
      question: "Is there something users can actually use, and did it move this quarter?",
      subs: [
        {
          key: "releases",
          label: "Releases in 90d",
          max: 12,
          measure: (m) =>
            m.releases90d === null
              ? null
              : { value: m.releases90d, ratio: m.releases90d <= 0 ? 0 : m.releases90d === 1 ? 0.4 : m.releases90d === 2 ? 0.7 : 1 },
        },
        {
          key: "recency",
          label: "Days since last release",
          max: 8,
          measure: (m) =>
            m.daysSinceRelease === null
              ? null
              : { value: `${m.daysSinceRelease}d`, ratio: m.daysSinceRelease <= 14 ? 1 : m.daysSinceRelease <= 45 ? 0.7 : m.daysSinceRelease <= 90 ? 0.4 : 0.1 },
        },
        {
          key: "deploys",
          label: "Programs active in 90d",
          max: 6,
          measure: (m) =>
            m.programsChecked === 0 ? null : { value: m.activePrograms, ratio: m.activePrograms <= 0 ? 0 : m.activePrograms === 1 ? 0.7 : 1 },
        },
        {
          key: "site",
          label: "Product reachable",
          max: 4,
          measure: (m) => (m.siteUp === null ? null : { value: m.siteUp ? "up" : "down", ratio: m.siteUp ? 1 : 0 }),
        },
      ],
    },
    {
      key: "code",
      label: "Code activity",
      weight: 25,
      question: "Is the team writing code in the open, and is more than one person doing it?",
      subs: [
        {
          key: "commits",
          label: "Commits in 90d",
          max: 10,
          measure: (m) =>
            m.commits90d === null
              ? null
              : { value: m.commits90d, ratio: m.commits90d <= 0 ? 0 : m.commits90d < 20 ? 0.2 : m.commits90d < 100 ? 0.5 : m.commits90d < 500 ? 0.8 : 1 },
        },
        {
          key: "contributors",
          label: "Contributors in 90d",
          max: 8,
          measure: (m) =>
            m.contributors90d === null
              ? null
              : { value: m.contributors90d, ratio: m.contributors90d <= 0 ? 0 : m.contributors90d === 1 ? 0.4 : m.contributors90d < 5 ? 0.7 : 1 },
        },
        {
          key: "active",
          label: "Active repositories",
          max: 4,
          measure: (m) =>
            m.totalRepos ? { value: `${m.activeRepos}/${m.totalRepos}`, ratio: m.activeRepos / m.totalRepos } : null,
        },
        {
          key: "archived",
          label: "No archived repositories",
          max: 3,
          measure: (m) =>
            m.totalRepos ? { value: m.archivedRepos, ratio: m.archivedRepos === 0 ? 1 : m.archivedRepos === 1 ? 0.5 : 0 } : null,
        },
      ],
    },
    {
      key: "onchain",
      label: "Onchain substance",
      weight: 20,
      question: "Is there a deployed program on Solana, and is it being used now?",
      subs: [
        {
          key: "verified",
          label: "Verified programs",
          max: 8,
          measure: (m) =>
            m.programsChecked === 0
              ? null
              : { value: m.verifiedPrograms, ratio: m.verifiedPrograms <= 0 ? 0 : m.verifiedPrograms === 1 ? 0.6 : 1 },
        },
        {
          key: "activity",
          label: "Program touched in 14d",
          max: 7,
          measure: (m) =>
            m.daysSinceActivity === null
              ? null
              : { value: `${m.daysSinceActivity}d`, ratio: m.daysSinceActivity <= 14 ? 1 : m.daysSinceActivity <= 45 ? 0.6 : m.daysSinceActivity <= 90 ? 0.3 : 0 },
        },
        {
          key: "transactions",
          label: "Sampled recent transactions",
          max: 5,
          measure: (m) =>
            m.signaturesSampled === null
              ? null
              : { value: m.signaturesSampled, ratio: m.signaturesSampled <= 0 ? 0 : m.signaturesSampled < 100 ? 0.3 : m.signaturesSampled < 1000 ? 0.6 : 1 },
        },
      ],
    },
  ],
};

/** Flatten a snapshot into the numbers the methodology scores. */
export function deriveMetrics(obs) {
  const priors = obs.founder?.priors ?? [];
  const statuses = priors.map((prior) => (prior.status ?? "unknown").toLowerCase());
  const positives = statuses.filter((s) => ["acquired", "live", "operating", "active"].includes(s));

  const programTimes = (obs.programs ?? [])
    .map((prog) => prog.lastActivityAt)
    .filter(Boolean)
    .map((iso) => daysBetween(iso, new Date().toISOString()));
  const activePrograms = (obs.programs ?? []).filter((prog) => prog.activityWithin90d).length;
  const verifiedPrograms = (obs.programs ?? []).filter((prog) => prog.verified).length;
  const sampled = (obs.programs ?? []).reduce((sum, prog) => sum + (prog.recentSignatures ?? 0), 0);

  return {
    founderKnown: Boolean(obs.founder?.known),
    founderCount: obs.founder?.count ?? 0,
    priorProjects: obs.founder?.known ? priors.length : null,
    priorGood: priors.length ? positives.length > 0 : null,

    releases90d: obs.code?.ok ? obs.code.totals?.releases90d ?? 0 : null,
    daysSinceRelease: obs.shipped?.latestReleaseAt
      ? Math.max(0, daysBetween(obs.shipped.latestReleaseAt, new Date().toISOString()))
      : obs.code?.ok
        ? null
        : null,
    activePrograms,
    programsChecked: (obs.programs ?? []).length,
    siteUp: obs.shipped?.siteUp ?? null,

    commits90d: obs.code?.ok ? obs.code.totals?.commits90d ?? 0 : null,
    contributors90d: obs.code?.ok ? obs.code.totals?.contributors90d ?? 0 : null,
    activeRepos: obs.code?.totals?.activeRepos ?? 0,
    totalRepos: obs.code?.totals?.totalRepos ?? null,
    archivedRepos: obs.code?.totals?.archivedRepos ?? 0,

    verifiedPrograms,
    daysSinceActivity: programTimes.length ? Math.min(...programTimes) : null,
    signaturesSampled: (obs.programs ?? []).length ? sampled : null,
  };
}

export function gradeFor(score) {
  if (score === null) return "—";
  if (score >= 80) return "A";
  if (score >= 65) return "B";
  if (score >= 50) return "C";
  return "D";
}

export function confidenceFor(coverage) {
  if (coverage >= 85) return "high";
  if (coverage >= 60) return "medium";
  return "low";
}

/** Score a snapshot. Returns axis detail plus every sub-metric's evidence. */
export function scoreObservation(obs) {
  const metrics = deriveMetrics(obs);

  const axes = METHODOLOGY.axes.map((axis) => {
    const subs = axis.subs.map((sub) => {
      const measured = sub.measure(metrics);
      if (!measured) {
        return {
          key: sub.key,
          label: sub.label,
          max: sub.max,
          measurable: false,
          value: null,
          ratio: null,
          points: 0,
          note: "not measured",
        };
      }
      const ratio = clamp(measured.ratio);
      return {
        key: sub.key,
        label: sub.label,
        max: sub.max,
        measurable: true,
        value: measured.value,
        ratio,
        points: round(sub.max * ratio),
        note: measured.note ?? null,
      };
    });

    const possible = subs.filter((s) => s.measurable).reduce((sum, s) => sum + s.max, 0);
    const earned = subs.reduce((sum, s) => sum + s.points, 0);
    return {
      key: axis.key,
      label: axis.label,
      question: axis.question,
      weight: axis.weight,
      earned: round(earned),
      possible,
      ratio: possible ? earned / possible : null,
      subs,
    };
  });

  const measuredWeight = axes.filter((a) => a.possible > 0).reduce((sum, a) => sum + a.weight, 0);
  const score =
    measuredWeight === 0
      ? null
      : round((100 * axes.reduce((sum, a) => sum + (a.ratio ?? 0) * a.weight, 0)) / measuredWeight);

  const coverage = measuredWeight;
  return {
    methodology: METHODOLOGY.version,
    score,
    grade: gradeFor(score),
    confidence: confidenceFor(coverage),
    coverage,
    axes,
    metrics,
    gaps: axes.filter((a) => a.possible === 0).map((a) => ({ key: a.key, label: a.label, weight: a.weight })),
  };
}

/** The three cheapest points still on the table, for the "what would raise this" section. */
export function improvements(scored, limit = 4) {
  return scored.axes
    .flatMap((axis) => axis.subs.map((sub) => ({ axis: axis.label, ...sub })))
    .filter((sub) => sub.measurable && sub.points < sub.max - 0.05)
    .sort((a, b) => b.max - b.points - (a.max - a.points))
    .slice(0, limit)
    .map((sub) => ({
      axis: sub.axis,
      signal: sub.label,
      available: round(sub.max - sub.points),
      current: sub.value,
    }));
}

export function methodologySummary() {
  return {
    version: METHODOLOGY.version,
    updated: METHODOLOGY.updated,
    windows: METHODOLOGY.windows,
    coverageRule:
      "A signal that was not measured is removed from the denominator. Missing data lowers coverage, never the score.",
    axes: METHODOLOGY.axes.map((axis) => ({
      key: axis.key,
      label: axis.label,
      weight: axis.weight,
      question: axis.question,
      signals: axis.subs.map((sub) => ({ key: sub.key, label: sub.label, max: sub.max })),
    })),
    generated: today(),
  };
}
