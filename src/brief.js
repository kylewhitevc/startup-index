import { nf } from "./lib/io.js";
import { classify } from "./feed.js";
import { improvements, METHODOLOGY } from "./score.js";

const round1 = (n) => Math.round(n * 10) / 10;
const median = (nums) => {
  const list = nums.filter((n) => typeof n === "number").sort((a, b) => a - b);
  if (!list.length) return null;
  const mid = Math.floor(list.length / 2);
  return list.length % 2 ? list[mid] : round1((list[mid - 1] + list[mid]) / 2);
};

function rowOf(obs, previousObs, scored, previousScored) {
  const parsed = classify(previousObs ?? null, obs, previousScored?.score ?? null, scored?.score ?? null);
  return {
    id: obs.project.id,
    name: obs.project.name,
    ticker: obs.project.ticker,
    category: obs.project.category,
    score: scored.score,
    grade: scored.grade,
    coverage: scored.coverage,
    delta:
      scored.score != null && previousScored?.score != null ? round1(scored.score - previousScored.score) : null,
    status: parsed.status,
    changes: parsed.changes,
    regressions: parsed.regressions,
    axes: scored.axes,
    gaps: scored.gaps,
    scored,
  };
}

const why = (row) => {
  const bits = [...row.regressions, ...row.changes].map((c) => c.text);
  return bits.length ? bits.join("; ") : "no material change";
};

/**
 * The brief is the paid artifact: one page a fund can read in four minutes and
 * act on. Everything in it is generated from two stored snapshots, so a
 * subscriber can reproduce any number in it.
 */
export function buildBrief({ source, sample, from, to, current, previous, scores, previousScores }) {
  const rows = [...current.values()].map((obs) =>
    rowOf(obs, previous.get(obs.project.id) ?? null, scores.get(obs.project.id), previousScores.get(obs.project.id) ?? null)
  );

  const shipped = rows.filter((r) => r.status === "shipped").sort((a, b) => (b.delta ?? -99) - (a.delta ?? -99));
  const regressed = rows.filter((r) => r.status === "regressed");
  const stalled = rows.filter((r) => r.status === "stalled");
  const fresh = rows.filter((r) => r.status === "new");
  const scoredRows = rows.filter((r) => r.score != null);
  const med = median(scoredRows.map((r) => r.score));
  const topMover = [...scoredRows].filter((r) => r.delta != null).sort((a, b) => b.delta - a.delta)[0];
  const worst = [...regressed].sort((a, b) => (a.delta ?? 0) - (b.delta ?? 0))[0];
  const debt = rows.filter((r) => r.coverage < 100).sort((a, b) => a.coverage - b.coverage);

  const md = [];
  md.push(`# Solana Shipped — ${from} → ${to}`, "");
  md.push(
    `> **${sample ? "SAMPLE DATA" : "LIVE DATA"}** · ${rows.length} projects · ${shipped.length} shipped · ${regressed.length} regressed · methodology v${METHODOLOGY.version}`,
    ""
  );

  const line = [
    `${shipped.length} of ${rows.length} projects shipped in the window`,
    regressed.length ? `${regressed.length} regressed (${worst ? worst.name : "—"})` : "nothing regressed",
    med != null ? `median score ${med}` : null,
    topMover && topMover.delta > 0 ? `${topMover.name} moved most (+${topMover.delta})` : null,
  ]
    .filter(Boolean)
    .join("; ");
  md.push("## In one line", "", `${line}.`, "");

  md.push("## Movers", "", "| Project | Score | Δ | Coverage | Why |", "| --- | --- | --- | --- | --- |");
  for (const row of [...scoredRows].sort((a, b) => (b.delta ?? -99) - (a.delta ?? -99)).slice(0, 8)) {
    const delta = row.delta == null ? "—" : row.delta > 0 ? `▲${row.delta}` : row.delta < 0 ? `▼${Math.abs(row.delta)}` : "—";
    md.push(`| **${row.name}** | ${row.score} ${row.grade} | ${delta} | ${row.coverage}% | ${why(row)} |`);
  }
  md.push("");

  const section = (title, group) => {
    if (!group.length) return;
    md.push(`## ${title} — ${group.length}`, "");
    for (const row of group) {
      const score = row.score == null ? "unscored" : `${row.score} ${row.grade} (${row.coverage}% coverage)`;
      md.push(`- **${row.name}** — ${why(row)} · ${score}`);
    }
    md.push("");
  };

  section("Shipped", shipped);
  section("Regressed", regressed);
  section("Stalled", stalled);
  section("New to the index", fresh);

  if (debt.length) {
    md.push("## Coverage debt — discount these scores", "");
    md.push(
      "A score built on three axes is a weaker claim than the same number on four. These are the projects where the index is missing data, and what is missing:",
      ""
    );
    md.push("| Project | Coverage | Missing |");
    md.push("| --- | --- | --- |");
    for (const row of debt) {
      md.push(`| ${row.name} | ${row.coverage}% | ${row.gaps.map((g) => g.label.toLowerCase()).join(", ") || "—"} |`);
    }
    md.push("");
  }

  const subject = shipped[0] ?? [...scoredRows].sort((a, b) => b.score - a.score)[0];
  if (subject) {
    md.push(`## Deep dive — ${subject.name}`, "");
    md.push(`**${subject.score}/100 · grade ${subject.grade} · coverage ${subject.coverage}% (${subject.scored.confidence} confidence)**`, "");
    md.push(`- ${subject.scored.axes.map((a) => `${a.label} ${a.possible ? a.earned + "/" + a.possible : "unmeasured"}`).join(" · ")}`);
    const founder = subject.scored.metrics;
    md.push(
      `- Founder record: ${founder.founderKnown ? `${founder.founderCount} named, ${founder.priorProjects ?? 0} prior project(s)` : "not on record — this axis is unmeasured, not zero"}`
    );
    md.push(`- Activity: ${nf(founder.releases90d)} releases / 90d · ${nf(founder.commits90d)} commits / 90d · ${nf(founder.contributors90d)} contributors`);
    md.push(`- Onchain: ${founder.verifiedPrograms}/${founder.programsChecked} programs verified, last touched ${founder.daysSinceActivity == null ? "unknown" : founder.daysSinceActivity + "d ago"}`);
    const next = improvements(subject.scored, 3);
    if (next.length) {
      md.push(`- Next points available: ${next.map((n) => `${n.signal} (+${n.available.toFixed(1)})`).join(", ")}`);
    }
    md.push("");
  }

  md.push("## How to read this", "");
  md.push(
    `Four axes, fixed weights — founder history ${METHODOLOGY.axes[0].weight}, shipped work ${METHODOLOGY.axes[1].weight}, code activity ${METHODOLOGY.axes[2].weight}, onchain substance ${METHODOLOGY.axes[3].weight}. A signal that could not be measured leaves the denominator: missing data lowers coverage, never the score. Grades: A ≥ 80, B 65–79.9, C 50–64.9, D < 50.`,
    ""
  );
  md.push(`Source snapshots: \`data/snapshots/${source}/${from}\` and \`${to}\`. Method: \`docs/METHODOLOGY.md\` v${METHODOLOGY.version}.`, "");

  md.push("## What a subscription adds", "");
  md.push("- Every weekly diff since inception, not just the current window");
  md.push("- JSON API access to snapshots and scores, with a licence to use them internally");
  md.push("- Alerts when a project you hold loses program verification or goes quiet");
  md.push("- The evidence table behind every score, per project, on request");
  md.push("");

  md.push("## Appendix — full table", "");
  md.push("| Project | Category | Score | Grade | Coverage | Shipped | Code | Onchain | Founder |");
  md.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const row of rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1))) {
    const cell = (key) => {
      const axis = row.axes.find((a) => a.key === key);
      return axis && axis.possible ? `${axis.earned}/${axis.possible}` : "—";
    };
    md.push(
      `| ${row.name} | ${row.category} | ${row.score ?? "—"} | ${row.grade} | ${row.coverage}% | ${cell("shipped")} | ${cell("code")} | ${cell("onchain")} | ${cell("founder")} |`
    );
  }
  md.push("");

  const markdown = md.join("\n");
  const appendixAt = markdown.indexOf("## Appendix");
  const publicMarkdown = appendixAt > 0 ? markdown.slice(0, appendixAt).trimEnd() + "\n" : markdown;

  return {
    markdown,
    publicMarkdown,
    json: {
      from,
      to,
      source,
      sample,
      methodology: METHODOLOGY.version,
      counts: { projects: rows.length, shipped: shipped.length, regressed: regressed.length, stalled: stalled.length, new: fresh.length },
      medianScore: med,
      projects: rows.map(({ scored, axes, gaps, ...rest }) => ({
        ...rest,
        axes: Object.fromEntries(axes.map((a) => [a.key, { earned: a.earned, possible: a.possible }])),
        gaps: gaps.map((g) => g.key),
      })),
    },
  };
}
