import { isoWeek, weekRange, nf } from "./lib/io.js";

const delta = (prev, cur) => (prev == null || cur == null ? null : cur - prev);

/**
 * Classify one project's week. Regressions win over shipments, because a site
 * that went dark matters more than a tag that was cut.
 */
export function classify(prev, cur, prevScore, curScore) {
  const changes = [];
  const regressions = [];

  if (!prev) {
    return { status: "new", changes: [{ kind: "new", text: "first observation in the index" }], regressions, scoreDelta: null };
  }

  const releases = delta(prev.code?.totals?.releases90d, cur.code?.totals?.releases90d);
  const commits = delta(prev.code?.totals?.commits90d, cur.code?.totals?.commits90d);
  const programs = delta(prev.shipped?.activePrograms, cur.shipped?.activePrograms);
  const verified = delta(
    (prev.programs ?? []).filter((p) => p.verified).length,
    (cur.programs ?? []).filter((p) => p.verified).length
  );
  const archived = delta(prev.code?.totals?.archivedRepos, cur.code?.totals?.archivedRepos);
  const releaseAge = (o) =>
    o?.shipped?.latestReleaseAt ? Math.max(0, Math.round((Date.now() - new Date(o.shipped.latestReleaseAt).getTime()) / 86400000)) : null;
  const daysSinceRelease = releaseAge(cur);

  if (releases > 0) {
    changes.push({
      kind: "release",
      text: `${releases} new release${releases === 1 ? "" : "s"}${cur.shipped?.latestRelease ? ` (latest ${cur.shipped.latestRelease})` : ""}`,
    });
  }
  if (commits != null && commits >= 25) changes.push({ kind: "commits", text: `+${nf(commits)} commits in the 90-day window` });
  if (programs > 0) changes.push({ kind: "program", text: `${programs} more program${programs === 1 ? "" : "s"} active` });

  if (verified < 0) regressions.push({ kind: "program", text: `program verification lost` });
  if (archived > 0) regressions.push({ kind: "repo", text: `${archived} repo${archived === 1 ? "" : "s"} newly archived` });
  if (prev.shipped?.siteUp === true && cur.shipped?.siteUp === false) regressions.push({ kind: "site", text: "product site stopped responding" });
  if (commits != null && commits <= -25) regressions.push({ kind: "commits", text: `${nf(commits)} commits as the window rolled forward` });
  else if (commits != null && commits < 0) changes.push({ kind: "commits", text: `${nf(commits)} commits as the window rolled forward` });

  let status = "quiet";
  if (regressions.length) status = "regressed";
  else if (changes.some((c) => c.kind === "release" || c.kind === "program") || (commits != null && commits >= 25)) status = "shipped";
  else if ((prev.code?.totals?.commits90d ?? 0) > 0 && (cur.code?.totals?.commits90d ?? 0) === 0) {
    status = "stalled";
    changes.push({ kind: "stalled", text: "no commits this window" });
  } else if (daysSinceRelease != null && daysSinceRelease >= 60) {
    status = "stalled";
    changes.push({ kind: "stalled", text: `${daysSinceRelease} days since the last release` });
  }

  return {
    status,
    changes,
    regressions,
    scoreDelta: prevScore != null && curScore != null ? Math.round((curScore - prevScore) * 10) / 10 : null,
  };
}

const SECTION_ORDER = ["shipped", "regressed", "stalled", "quiet", "new"];
const HEADINGS = {
  shipped: "Shipped",
  regressed: "Regressed",
  stalled: "Stalled",
  quiet: "Quiet",
  new: "New to the index",
};

function line(entry) {
  const bits = [...entry.regressions, ...entry.changes].map((c) => c.text).filter(Boolean);
  const score = entry.score == null ? "unscored" : `score ${entry.score}`;
  const arrow =
    entry.scoreDelta == null ? "" : entry.scoreDelta > 0 ? ` (▲${entry.scoreDelta})` : entry.scoreDelta < 0 ? ` (▼${Math.abs(entry.scoreDelta)})` : "";
  return `- **${entry.name}** — ${bits.length ? bits.join(", ") : "no material change"} · ${score}${arrow}`;
}

/**
 * Build the weekly shipped-work feed from two snapshot sets. The diff is
 * computed from stored snapshots, so any week can be regenerated exactly.
 */
export function buildFeed({ source, sample, currentDate, previousDate, current, previous, scores, previousScores = new Map() }) {
  const week = isoWeek(currentDate);
  const { start, end } = weekRange(currentDate);
  const entries = [];

  for (const [id, obs] of current) {
    const prev = previous.get(id) ?? null;
    const result = classify(prev, obs, previousScores.get(id)?.score ?? null, scores.get(id)?.score ?? null);
    entries.push({
      id,
      name: obs.project.name,
      ticker: obs.project.ticker,
      category: obs.project.category,
      status: result.status,
      changes: result.changes,
      regressions: result.regressions,
      score: scores.get(id)?.score ?? null,
      grade: scores.get(id)?.grade ?? "—",
      coverage: scores.get(id)?.coverage ?? null,
      previousScore: previousScores.get(id)?.score ?? null,
      scoreDelta: result.scoreDelta,
    });
  }

  const counts = Object.fromEntries(SECTION_ORDER.map((key) => [key, entries.filter((e) => e.status === key).length]));

  const md = [];
  md.push(`# Shipped work · week ${week}`, "");
  md.push(
    `**Window** ${start} → ${end} · **Diff** ${previousDate} → ${currentDate} · **Projects** ${entries.length} · **Source** ${source}${sample ? " (SAMPLE)" : ""}`,
    ""
  );
  if (sample) {
    md.push("> **SAMPLE DATA** — this feed is generated from synthetic fixtures to demonstrate the pipeline. It does not describe real projects.", "");
  }

  for (const key of SECTION_ORDER) {
    const group = entries.filter((e) => e.status === key);
    if (!group.length) continue;
    md.push(`## ${HEADINGS[key]} — ${group.length}`, "");
    group.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    for (const entry of group) md.push(line(entry));
    md.push("");
  }

  return {
    json: {
      week,
      window: { start, end },
      diff: { from: previousDate, to: currentDate },
      source,
      sample,
      counts,
      projects: entries,
    },
    markdown: md.join("\n"),
  };
}
