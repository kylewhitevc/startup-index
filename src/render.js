import { ensureDir, writeText, writeJson, esc, nf, isoWeek } from "./lib/io.js";
import { renderCard } from "./card.js";
import { methodologySummary } from "./score.js";
import { CSS } from "./css.js";

/** Inline formatting for the small Markdown subset the cards and feeds emit. */
function inline(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" rel="noopener noreferrer">$1</a>');
}

const isSeparator = (cells) => cells.every((cell) => /^-{2,}$/.test(cell.replace(/:/g, "").trim()));

export function mdToHtml(md) {
  const lines = md.split("\n");
  const out = [];
  let inList = false;
  let inTable = false;

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };
  const closeTable = () => {
    if (inTable) {
      out.push("</tbody></table>");
      inTable = false;
    }
  };

  for (const line of lines) {
    if (!line.trim()) {
      closeList();
      closeTable();
      continue;
    }

    if (line.startsWith("|")) {
      closeList();
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (isSeparator(cells)) continue;
      if (!inTable) {
        out.push(`<table><thead><tr>${cells.map((c) => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>`);
        inTable = true;
        continue;
      }
      out.push(`<tr>${cells.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`);
      continue;
    }
    closeTable();

    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      closeList();
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }

    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) {
      closeList();
      out.push(`<p class="note">${inline(quote[1])}</p>`);
      continue;
    }

    const item = /^-\s+(.*)$/.exec(line);
    if (item) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(item[1])}</li>`);
      continue;
    }

    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }

  closeList();
  closeTable();
  return out.join("\n");
}

function longDate(iso) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Extensionless so the same markup works under the local server and Workers
// assets, which 307s any .html URL to its canonical form.
const NAV = [
  ["", "Projects", "projects"],
  ["feed/", "Weekly", "weekly"],
  ["brief/", "Brief", "brief"],
  ["api/index.json", "API", "api"],
];

function layout({ title, body, root = "", sample = false, date = null, page = "projects", hasBrief = true }) {
  const nav = NAV.filter(([, , key]) => key !== "brief" || hasBrief);
  const week = date ? isoWeek(date) : null;
  const dateline = [week ? `Week ${week.split("-W")[1]}` : null, week ? week.split("-W")[0] : null, date ? longDate(date) : null]
    .filter(Boolean)
    .join(" · ");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="An open index of Solana startups: founder history, shipped work, repository activity and verified onchain programs.">
<style>${CSS}</style>
</head>
<body>
<header class="masthead">
  <a class="wordmark" href="${root || "./"}">Startup Index <em>Solana</em></a>
  <nav class="top">
    ${nav.map(([href, label, key]) => `<a href="${root || "./"}${href}"${key === page ? ' aria-current="page"' : ""}>${label}</a>`).join("\n    ")}
  </nav>
</header>
<div class="dateline">
  <span>${esc(dateline || "Solana · open research")}</span>
  ${sample ? '<span class="stamp">Sample data</span>' : '<span class="stamp">Verified data</span>'}
</div>
<main>
${body}
</main>
<footer class="colophon">
  <p><strong>Startup Index</strong> — an open research index of Solana startups. Methodology v${methodologySummary().version}. Code under MIT; dataset under CC BY 4.0.</p>
  <p>Set in Iowan Old Style and the system sans-serif. No JavaScript, no trackers, no external assets. Every figure traces to a snapshot in <code>data/snapshots/</code>.</p>
  ${sample ? "<p class=\"footnote\">† This build uses the synthetic dataset, which exists to exercise the pipeline offline. It is not a description of any real project's activity.</p>" : ""}
</footer>
</body>
</html>`;
}

function deltaCell(current, previous) {
  if (previous == null || current == null) return '<td class="num down">—</td>';
  const d = Math.round((current - previous) * 10) / 10;
  if (d === 0) return '<td class="num down">—</td>';
  return `<td class="num ${d > 0 ? "up" : "down"}">${d > 0 ? "+" : "−"}${Math.abs(d)}</td>`;
}

/**
 * Render the site: leaderboard, one research page per project, the weekly feed,
 * the paywalled brief sample, and a JSON API mirroring all of it.
 */
export function renderSite({ outDir, source, date, observations, scores, previousObservations = new Map(), previousScores = new Map(), feed, brief = null }) {
  ensureDir(outDir);
  ensureDir(`${outDir}/p`);
  ensureDir(`${outDir}/feed`);
  ensureDir(`${outDir}/api/p`);

  const rows = [...observations.values()].sort((a, b) => (scores.get(b.project.id)?.score ?? -1) - (scores.get(a.project.id)?.score ?? -1));
  const sample = rows.some((obs) => obs.sample);
  const scored = rows.map((obs) => scores.get(obs.project.id)?.score).filter((s) => s != null);
  const mean = scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null;
  const median = scored.length ? scored.slice().sort((a, b) => a - b)[Math.floor(scored.length / 2)] : null;
  const shippedCount = rows.filter((obs) => (obs.code?.totals?.releases90d ?? 0) > 0).length;
  const verifiedCount = rows.reduce((sum, obs) => sum + (obs.programs ?? []).filter((p) => p.verified).length, 0);

  const table = `<table>
<thead><tr>
  <th class="name">Project</th><th>Category</th><th class="num">Score</th><th>Grade</th><th class="num">Coverage</th><th class="num">Releases</th><th class="num">Commits</th><th class="num">Week</th>
</tr></thead>
<tbody>
${rows
  .map((obs) => {
    const id = obs.project.id;
    const s = scores.get(id);
    return `<tr>
  <td class="name"><a href="p/${id}">${esc(obs.project.name)}</a>${obs.project.ticker ? `<span class="tick">${esc(obs.project.ticker)}</span>` : ""}</td>
  <td>${esc(obs.project.category)}</td>
  <td class="num"><span class="score">${s?.score ?? "—"}</span></td>
  <td><span class="grade">${esc(s?.grade ?? "—")}</span></td>
  <td class="num">${s?.coverage != null ? s.coverage + "%" : "—"}</td>
  <td class="num">${nf(obs.code?.totals?.releases90d ?? 0)}</td>
  <td class="num">${obs.code?.ok === false ? "n/a" : nf(obs.code?.totals?.commits90d ?? 0)}</td>
  ${deltaCell(s?.score ?? null, previousScores.get(id)?.score ?? null)}
</tr>`;
  })
  .join("\n")}
</tbody></table>
<p class="legend">Score is out of 100 on four weighted axes; coverage is the share of that weight the index could actually measure. Grades: A ≥ 80, B 65–79.9, C 50–64.9, D &lt; 50. Week is the change since the previous snapshot. A dash means no comparable reading, not a zero.</p>`;

  const body = `<h1 class="headline">What shipped on Solana, and who went quiet.</h1>
<p class="standfirst">Founder history, shipped work, repository activity and verified onchain programs for ${rows.length} projects — scored on a published method, with the arithmetic shown. Where a signal was missing, the record says so rather than guessing. <em>Method notes in <code>docs/METHODOLOGY.md</code>.</em></p>
${sample ? '<p class="notice"><b>Sample</b>This build reads from the synthetic fixture set. Run <code>npm run index:live</code> for measured data.</p>' : ""}
<dl class="figures">
  <div><dt>Projects</dt><dd>${rows.length}</dd></div>
  <div><dt>Median score</dt><dd>${median ?? "—"}</dd></div>
  <div><dt>Shipped · 90d</dt><dd>${shippedCount}</dd></div>
  <div><dt>Verified programs</dt><dd>${verifiedCount}</dd></div>
</dl>
${table}
<h2>On the method</h2>
<p>Four axes carry fixed weights: founder history ${methodologySummary().axes[0].weight}, shipped work ${methodologySummary().axes[1].weight}, code activity ${methodologySummary().axes[2].weight}, onchain substance ${methodologySummary().axes[3].weight}. A signal that could not be measured leaves the denominator, which is why a score can sit at 75% coverage without being marked down for the missing quarter. The alternative — scoring silence as failure — punishes projects for what the index cannot see.</p>
<p>Every card carries its evidence table, the date it was collected, and the next points still available. Nothing here is a ranking of quality; it is a record of observable work.</p>
<p class="legend">Machine-readable: <a href="api/index.json">api/index.json</a> · <a href="api/methodology.json">api/methodology.json</a>${feed ? ' · <a href="api/feed.json">api/feed.json</a>' : ""}${brief ? '<br>Sample of the paid brief: <a href="brief/">Solana Shipped</a>, with the appendix held back.' : ""}</p>`;

  writeText(`${outDir}/index.html`, layout({ title: "Startup Index — what shipped on Solana", body, sample, date, page: "projects", hasBrief: Boolean(brief) }));

  for (const obs of rows) {
    const id = obs.project.id;
    const s = scores.get(id);
    const md = renderCard(obs, s, { previous: previousObservations.get(id) ?? null, methodology: s.methodology });
    // The rail above already carries the score, grade and coverage.
    const withoutTitle = md.replace(/^#\s.*\n/, "").replace(/^\*\*[\d.]+\/100 · grade .*\n/m, "");

    const rail = `<div class="rail">
  <span class="big">${s?.score ?? "—"}</span>
  <span class="of">${s?.score != null ? `out of 100 · grade ${s.grade}` : "unscored"}</span>
  <dl>
    <dt>Coverage</dt><dd>${s?.coverage ?? "—"}% (${s?.confidence ?? "—"})</dd>
    <dt>Category</dt><dd>${esc(obs.project.category)}</dd>
    <dt>Collected</dt><dd>${esc(obs.date)}</dd>
    <dt>Programs</dt><dd>${(obs.programs ?? []).filter((p) => p.verified).length} of ${(obs.programs ?? []).length} verified</dd>
    <dt>Source</dt><dd>${obs.sample ? "Sample data" : "Live"}</dd>
    <dt>Method</dt><dd>v${esc(s?.methodology ?? "1.0.0")}</dd>
  </dl>
</div>`;

    const head = `<article class="note-head">
  <p class="kicker">Research note</p>
  <h1>${esc(obs.project.name)}${obs.project.ticker ? ` <span class="tick">${esc(obs.project.ticker)}</span>` : ""}</h1>
  <p class="byline"><span>Collected ${esc(longDate(obs.date))}</span><span>${obs.sample ? "Sample dataset" : "Live collection"}</span><span>Grade ${esc(s?.grade ?? "—")}</span></p>
</article>
<div class="split">${rail}<div class="prose">${mdToHtml(withoutTitle)}</div></div>`;

    writeText(`${outDir}/p/${id}.html`, layout({ title: `${obs.project.name} — Startup Index`, body: head, root: "../", sample: obs.sample, date, page: "projects", hasBrief: Boolean(brief) }));
    writeJson(`${outDir}/api/p/${id}.json`, { snapshot: obs, score: s });
  }

  const feedMarkdown = feed
    ? feed.markdown.replace(/^#\s.*\n?/, "")
    : `> **No weekly diff yet.** This build has a single snapshot for \`${source}\` (${date}). Index a second week and the feed appears.`;
  const feedBody = `<h1 class="headline">The week in work.</h1>
<p class="standfirst">What moved, what stalled, what broke. Diffed from stored snapshots, so any week can be regenerated exactly — a release is a release, not an assertion.</p>
${mdToHtml(feedMarkdown)}
<h2>Project notes</h2>
<ul>${rows.map((obs) => `<li><a href="../p/${obs.project.id}">${esc(obs.project.name)}</a></li>`).join("")}</ul>`;
  writeText(`${outDir}/feed/index.html`, layout({ title: "Weekly diff — Startup Index", body: feedBody, root: "../", sample: feed ? feed.json.sample : sample, date, page: "weekly", hasBrief: Boolean(brief) }));
  if (feed) {
    writeText(`${outDir}/feed/${feed.json.week}.html`, layout({ title: `Week ${feed.json.week} — Startup Index`, body: feedBody, root: "../", sample: feed.json.sample, date, page: "weekly", hasBrief: Boolean(brief) }));
    writeJson(`${outDir}/api/feed.json`, feed.json);
  }

  if (brief) {
    ensureDir(`${outDir}/brief`);
    const briefBody = `<h1 class="headline">Solana Shipped.</h1>
<p class="standfirst">The brief a fund pays for: movers, regressions, coverage debt and one deep dive, generated from the same snapshots as the cards so every figure can be reproduced. This page is the public sample — the full appendix is held back.</p>
${mdToHtml(brief.publicMarkdown)}`;
    writeText(`${outDir}/brief/index.html`, layout({ title: "Solana Shipped — the brief", body: briefBody, root: "../", sample, date, page: "brief", hasBrief: true }));
    writeJson(`${outDir}/api/brief.json`, brief.json);
  }

  writeJson(`${outDir}/api/index.json`, {
    generated: new Date().toISOString(),
    source,
    date,
    sample,
    methodology: methodologySummary(),
    projects: rows.map((obs) => {
      const s = scores.get(obs.project.id);
      return {
        id: obs.project.id,
        name: obs.project.name,
        ticker: obs.project.ticker,
        category: obs.project.category,
        score: s.score,
        grade: s.grade,
        coverage: s.coverage,
        confidence: s.confidence,
        axes: Object.fromEntries(s.axes.map((a) => [a.key, { earned: a.earned, possible: a.possible, weight: a.weight }])),
        snapshot: obs.date,
      };
    }),
  });
  writeJson(`${outDir}/api/methodology.json`, methodologySummary());

  return { pages: rows.length + 3, outDir };
}
