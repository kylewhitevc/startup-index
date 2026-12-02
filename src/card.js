import { improvements } from "./score.js";
import { nf } from "./lib/io.js";

const badge = (obs) => (obs.sample ? "SAMPLE DATA" : "LIVE DATA");

function provenanceLine(obs) {
  const collected = obs.generatedAt?.replace(".000Z", "Z") ?? "unknown";
  const what = obs.sample
    ? "synthetic fixtures — not real project activity"
    : obs.source === "live"
      ? "GitHub REST API + Solana mainnet RPC"
      : obs.source;
  return `> **${badge(obs)}** · collected ${collected} · ${what}`;
}

function axisTable(axis) {
  const rows = axis.subs.map(
    (sub) =>
      `| ${sub.label} | ${sub.measurable ? nf(sub.value) : "not measured"} | ${sub.measurable ? sub.points.toFixed(1) : "—"} | ${sub.max} |`
  );
  return [
    `| Signal | Value | Points | Max |`,
    `| --- | --- | --- | --- |`,
    ...rows,
    `| **Axis total** | | **${axis.earned.toFixed(1)}** | **${axis.possible}** |`,
  ].join("\n");
}

function founderSection(obs) {
  const f = obs.founder ?? {};
  if (!f.known) {
    return [
      "No founder is recorded in the registry for this project, so this axis is **unmeasured, not zero**.",
      "",
      "This is the gap the registry exists to close: hand-verified founder history is the one signal that no public API can supply.",
    ].join("\n");
  }
  const lines = [`**On record:** ${f.names.join(", ")}${f.source ? ` · source: ${f.source}` : ""}`, ""];
  if (!f.priors.length) {
    lines.push("No prior projects recorded. A first-time founder scores lower here than a repeat founder, which is a judgment the methodology makes explicitly rather than hiding.");
  } else {
    lines.push("| Prior project | Outcome | Year | Founder |", "| --- | --- | --- | --- |");
    for (const prior of f.priors) {
      lines.push(`| ${prior.name} | ${prior.status ?? "unknown"} | ${prior.year ?? "—"} | ${prior.founder} |`);
    }
    lines.push("", "Outcomes are editorial: *acquired* or *live* count positive; *shut_down* and *unknown* do not.");
  }
  return lines.join("\n");
}

function changesSection(obs, previous) {
  if (!previous) return "First observation for this project — no prior snapshot to compare.";
  const lines = [];
  const releases = (obs.code.totals.releases90d ?? 0) - (previous.code.totals.releases90d ?? 0);
  const commits = (obs.code.totals.commits90d ?? 0) - (previous.code.totals.commits90d ?? 0);
  const programs = (obs.shipped.activePrograms ?? 0) - (previous.shipped.activePrograms ?? 0);

  if (releases > 0) lines.push(`- **${releases}** new release${releases === 1 ? "" : "s"}${obs.shipped.latestRelease ? ` (latest \`${obs.shipped.latestRelease}\`)` : ""}`);
  if (commits > 0) lines.push(`- **+${nf(commits)}** commits in the 90-day window`);
  if (commits < 0) lines.push(`- **${nf(commits)}** commits (window rolled forward)`);
  if (programs > 0) lines.push(`- **+${programs}** program${programs === 1 ? "" : "s"} active on Solana`);
  if (programs < 0) lines.push(`- **${programs}** program${programs === -1 ? "" : "s"} no longer active`);
  if (obs.shipped.siteUp === false && previous.shipped.siteUp === true) lines.push("- **Product site stopped responding**");

  return lines.length ? lines.join("\n") : "No material change in the week.";
}

/**
 * Render the research card for one project as Markdown. The card is the unit of
 * work: everything it claims is traceable to a snapshot on disk.
 */
export function renderCard(obs, scored, { previous = null, methodology } = {}) {
  const name = obs.project.name;
  const ticker = obs.project.ticker ? ` (${obs.project.ticker})` : "";
  const measured = scored.axes.filter((axis) => axis.possible > 0);
  const out = [];

  out.push(`# ${name}${ticker}`, "");
  out.push(provenanceLine(obs), "");
  out.push(
    `**${scored.score ?? "—"}/100 · grade ${scored.grade} · coverage ${scored.coverage}% (${scored.confidence} confidence)**`,
    ""
  );
  const coverageNote = scored.gaps.length
    ? `${measured.length} of 4 axes measured. Unmeasured: ${scored.gaps
        .map((gap) => gap.label.toLowerCase())
        .join(", ")} (${scored.gaps.reduce((sum, gap) => sum + gap.weight, 0)}% of the weight).`
    : "All four axes measured.";
  out.push(`${coverageNote} Category: ${obs.project.category}.`, "");

  out.push("## Score by axis", "", "| Axis | Points | Of | Weight |", "| --- | --- | --- | --- |");
  for (const axis of scored.axes) {
    out.push(
      `| ${axis.label} | ${axis.possible ? axis.earned.toFixed(1) : "—"} | ${axis.possible || "—"} | ${axis.weight}% |`
    );
  }
  out.push("");

  out.push(previous ? `## What changed since ${previous.date}` : "## What changed", "", changesSection(obs, previous), "");
  out.push("## Founder history", "", founderSection(obs), "");
  out.push("## Shipped work", "", scored.axes.find((a) => a.key === "shipped").question, "");
  out.push(axisTable(scored.axes.find((a) => a.key === "shipped")), "");

  out.push("## Code activity", "", scored.axes.find((a) => a.key === "code").question, "");
  out.push(axisTable(scored.axes.find((a) => a.key === "code")), "");
  if (obs.code.repos?.length) {
    out.push("### Repositories sampled", "", "| Repository | Commits 90d | Contributors | Releases 90d | Archived |", "| --- | --- | --- | --- | --- |");
    for (const repo of obs.code.repos) {
      out.push(
        `| [${repo.name}](${repo.url}) | ${nf(repo.commits90d)}${repo.commitsCapped ? "+" : ""} | ${repo.authors?.length ?? "—"} | ${repo.releases90d} | ${repo.archived ? "yes" : "no"} |`
      );
    }
    out.push("");
  }

  out.push("## Onchain substance", "", scored.axes.find((a) => a.key === "onchain").question, "");
  out.push(axisTable(scored.axes.find((a) => a.key === "onchain")), "");
  if (obs.programs?.length) {
    out.push("| Program | Verified | Last activity | Sampled signatures |", "| --- | --- | --- | --- |");
    for (const prog of obs.programs) {
      out.push(
        `| \`${prog.address}\` | ${prog.verified ? "yes" : "no"} | ${prog.lastActivityAt ? prog.lastActivityAt.slice(0, 10) : "—"} | ${nf(prog.recentSignatures)} |`
      );
    }
    out.push("");
  }

  out.push("## What would raise this score", "");
  const next = improvements(scored, 4);
  if (!next.length) {
    out.push("Nothing measurable is left on the table at this methodology version.");
  } else {
    for (const item of next) {
      out.push(`- **${item.axis} / ${item.signal}** — +${item.available.toFixed(1)} points available (currently ${nf(item.current)}).`);
    }
  }
  out.push("");

  if (scored.gaps.length) {
    out.push("## Coverage gaps", "");
    for (const gap of scored.gaps) {
      out.push(`- **${gap.label}** (${gap.weight}% weight) — no signal available for this project yet.`);
    }
    out.push("");
  }

  out.push("## Sources", "");
  if (obs.project.site) out.push(`- Product: ${obs.project.site}`);
  if (obs.project.org) out.push(`- Code: https://github.com/${obs.project.org}`);
  out.push(`- Registry: \`data/registry.json\``);
  out.push(`- Methodology: v${methodology ?? scored.methodology} (\`docs/METHODOLOGY.md\`)`);
  if (obs.provenance?.length) {
    for (const prov of obs.provenance) {
      out.push(`- \`${prov.field}\` ← ${prov.source}${prov.ok ? "" : " (failed)"}${prov.note ? ` — ${prov.note}` : ""}`);
    }
  }
  out.push("");

  return out.join("\n");
}
