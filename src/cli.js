#!/usr/bin/env node
import { fileURLToPath } from "node:url";

import { loadRegistry, selectProjects } from "./lib/registry.js";
import { loadFixtures, fixtureDates, collectFixture } from "./sources/fixtures.js";
import { collectGithub } from "./sources/github.js";
import { inspectProgram, verifyRegistryPrograms } from "./sources/solana.js";
import { checkSite } from "./sources/site.js";
import { scoreObservation, methodologySummary } from "./score.js";
import { renderCard } from "./card.js";
import { buildFeed } from "./feed.js";
import { buildBrief } from "./brief.js";
import { renderSite } from "./render.js";
import { serve } from "./server.js";
import { p, readJson, writeJson, writeText, subDirs, listJsonFiles, today, isoWeek } from "./lib/io.js";

const argv = process.argv.slice(2);

function flag(name, fallback = null) {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const next = argv[i + 1];
  if (!next || next.startsWith("--")) return true;
  return next;
}
const num = (v) => (v == null || v === true ? null : Number(v));
const listOf = (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : null);

const snapshotsDir = (source) => p("data/snapshots", source);
const snapshotDateDir = (source, date) => p("data/snapshots", source, date);

function loadSnapshotSet(source, date) {
  const dir = snapshotDateDir(source, date);
  const files = listJsonFiles(dir);
  if (!files.length) throw new Error(`No snapshots for ${source} on ${date} (${dir})`);
  const map = new Map();
  for (const file of files) {
    const obs = readJson(file);
    if (obs?.project?.id) map.set(obs.project.id, obs);
  }
  return map;
}

function snapshotDates(source) {
  return subDirs(snapshotsDir(source));
}

function pickSource() {
  const explicit = flag("source");
  if (typeof explicit === "string") return explicit;
  const candidates = ["live", "fixtures"].filter((s) => snapshotDates(s).length >= 2);
  return candidates[0] ?? "fixtures";
}

function printScores(observations) {
  const rows = [...observations.values()]
    .map((obs) => ({ obs, scored: scoreObservation(obs) }))
    .sort((a, b) => (b.scored.score ?? -1) - (a.scored.score ?? -1));
  console.log("");
  console.log("  project        score  grade  coverage");
  console.log("  " + "-".repeat(44));
  for (const { obs, scored } of rows) {
    console.log(
      `  ${obs.project.id.padEnd(14)} ${String(scored.score ?? "—").padStart(5)}  ${scored.grade.padEnd(5)}  ${String(scored.coverage + "%").padStart(6)}`
    );
  }
  console.log("");
  return rows;
}

async function cmdIndex({ source: sourceOverride, date: dateOverride } = {}) {
  const source = sourceOverride ?? flag("source", "fixtures");
  const registry = loadRegistry();
  const ids = listOf(flag("projects"));
  const limit = num(flag("limit"));
  const projects = selectProjects(registry, { ids, limit });
  const out = new Map();

  if (source === "fixtures") {
    const fixtures = loadFixtures();
    const date = dateOverride ?? flag("date", fixtureDates(fixtures).at(-1));
    for (const project of projects) {
      const obs = collectFixture({ project, date, fixtures });
      if (!obs) {
        console.log(`  skip ${project.id}: not listed in the ${date} fixture week`);
        continue;
      }
      writeJson(p("data/snapshots/fixtures", date, `${project.id}.json`), obs);
      out.set(project.id, obs);
    }
    console.log(`Indexed ${out.size} projects from fixtures → data/snapshots/fixtures/${date}`);
    printScores(out);
    return out;
  }

  if (source !== "live") throw new Error(`Unknown source "${source}". Use live or fixtures.`);

  const date = dateOverride ?? flag("date", today());
  const maxRepos = num(flag("max-repos")) ?? 3;
  const refresh = Boolean(flag("refresh"));
  const verified = readJson(p("data/verified-programs.json"), { programs: {} }) ?? { programs: {} };
  verified.programs ??= {};
  let cacheChanged = false;

  for (const project of projects) {
    console.log(`• ${project.name} (${project.id})`);
    const obs = await collectGithub({ project, date, maxRepos, refresh, log: (m) => console.log(m) });

    obs.programs = [];
    for (const address of project.programs) {
      const key = `${project.id}:${address}`;
      let record = verified.programs[key];
      if (!record || refresh) {
        record = { project: project.id, ...(await inspectProgram(address)), checkedAt: new Date().toISOString() };
        verified.programs[key] = record;
        cacheChanged = true;
        console.log(`  program ${address.slice(0, 8)}… ${record.verified ? "verified" : record.error ?? "unverified"}`);
      }
      obs.programs.push(record);
    }

    const site = await checkSite(project.site);
    obs.shipped.siteUp = site.up;
    obs.provenance.push({
      field: "site",
      source: "http",
      ok: site.up !== null,
      note: site.error ?? `HTTP ${site.status}`,
    });
    obs.shipped.activePrograms = obs.programs.filter((prog) => prog.activityWithin90d).length;
    obs.discovery = {
      verifiedPrograms: obs.programs.filter((prog) => prog.verified).length,
      programsChecked: obs.programs.length,
    };

    writeJson(p("data/snapshots/live", date, `${project.id}.json`), obs);
    out.set(project.id, obs);

    if (obs.code.error?.includes("rate limited")) {
      console.warn("  ! GitHub rate limit hit. Set GITHUB_TOKEN, or re-run later — cached responses are reused.");
    }
  }

  if (cacheChanged) writeJson(p("data/verified-programs.json"), verified);
  console.log(`\nIndexed ${out.size} projects live → data/snapshots/live/${date}`);
  printScores(out);
  return out;
}

function cmdFeed({ source: sourceOverride, from, to } = {}) {
  const source = sourceOverride ?? pickSource();
  const dates = snapshotDates(source);
  if (dates.length < 2) throw new Error(`Need at least 2 snapshot dates for "${source}"; found ${dates.length}. Run \`npm run demo\` first.`);

  const previousDate = from ?? flag("from", dates[dates.length - 2]);
  const currentDate = to ?? flag("to", dates[dates.length - 1]);
  const current = loadSnapshotSet(source, currentDate);
  const previous = loadSnapshotSet(source, previousDate);

  const scores = new Map([...current].map(([id, obs]) => [id, scoreObservation(obs)]));
  const previousScores = new Map([...previous].map(([id, obs]) => [id, scoreObservation(obs)]));
  const sample = [...current.values()][0]?.sample ?? false;

  const feed = buildFeed({ source, sample, currentDate, previousDate, current, previous, scores, previousScores });
  const week = isoWeek(currentDate);
  writeText(p("data/feed", source, `${week}.md`), feed.markdown);
  writeJson(p("data/feed", source, `${week}.json`), feed.json);
  writeJson(p("data/feed", source, "latest.json"), feed.json);

  console.log(feed.markdown);
  console.log(`\nWrote data/feed/${source}/${week}.md`);
  return feed;
}

function cmdCards({ source: sourceOverride, date: dateOverride } = {}) {
  const source = sourceOverride ?? pickSource();
  const dates = snapshotDates(source);
  if (!dates.length) throw new Error(`No snapshots for "${source}". Run \`npm run demo\` or \`npm run index:live\` first.`);
  const date = dateOverride ?? dates[dates.length - 1];
  const current = loadSnapshotSet(source, date);
  const previous = dates.length > 1 ? loadSnapshotSet(source, dates[dates.length - 2]) : new Map();

  for (const [id, obs] of current) {
    const scored = scoreObservation(obs);
    const md = renderCard(obs, scored, { previous: previous.get(id) ?? null, methodology: scored.methodology });
    writeText(p("data/cards", source, `${id}.md`), md);
  }
  console.log(`Wrote ${current.size} research cards → data/cards/${source}/`);
  return current;
}

function cmdBuild({ source: sourceOverride, outDir, date: dateOverride } = {}) {
  const source = sourceOverride ?? pickSource();
  const dates = snapshotDates(source);
  if (!dates.length) throw new Error(`No snapshots for "${source}". Run \`npm run demo\` or \`npm run index:live\` first.`);
  const date = dateOverride ?? dates[dates.length - 1];
  const current = loadSnapshotSet(source, date);
  const previous = dates.length > 1 ? loadSnapshotSet(source, dates[dates.length - 2]) : new Map();

  const scores = new Map([...current].map(([id, obs]) => [id, scoreObservation(obs)]));
  const previousScores = new Map([...previous].map(([id, obs]) => [id, scoreObservation(obs)]));

  for (const [id, obs] of current) {
    writeText(p("data/cards", source, `${id}.md`), renderCard(obs, scores.get(id), { previous: previous.get(id) ?? null, methodology: scores.get(id).methodology }));
  }

  const sample = [...current.values()][0]?.sample ?? false;
  const from = dates.length > 1 ? dates[dates.length - 2] : null;
  const feed =
    previous.size && from
      ? buildFeed({ source, sample, currentDate: date, previousDate: from, current, previous, scores, previousScores })
      : null;

  if (feed) {
    const week = isoWeek(date);
    writeText(p("data/feed", source, `${week}.md`), feed.markdown);
    writeJson(p("data/feed", source, `${week}.json`), feed.json);
    writeJson(p("data/feed", source, "latest.json"), feed.json);
  }

  const brief = previous.size && from ? buildBrief({ source, sample, from, to: date, current, previous, scores, previousScores }) : null;
  if (brief) writeJson(p("data/briefs", source, `${date}.json`), brief.json);

  const target = outDir ?? flag("out", p("site"));
  const result = renderSite({ outDir: target, source, date, observations: current, scores, previousObservations: previous, previousScores, feed, brief });
  console.log(`Built ${result.pages} pages → ${result.outDir}`);
  if (feed) console.log(`Feed: ${isoWeek(date)} · ${Object.entries(feed.json.counts).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(", ")}`);
  return result;
}

async function cmdDemo() {
  const fixtures = loadFixtures();
  const dates = fixtureDates(fixtures);
  console.log(`Demo: ${dates.length} fixture weeks (${dates.join(", ")})`);
  for (const date of dates) await cmdIndex({ source: "fixtures", date });
  cmdFeed({ source: "fixtures" });
  cmdBuild({ source: "fixtures", outDir: p("site") });
  console.log("\nDone. Run `npm run serve` and open http://localhost:4173/");
}

function cmdBrief({ source: sourceOverride } = {}) {
  const source = sourceOverride ?? pickSource();
  const dates = snapshotDates(source);
  if (dates.length < 2) throw new Error(`Need two snapshot dates for a brief; found ${dates.length} for "${source}".`);

  const previousDate = flag("from", dates[dates.length - 2]);
  const currentDate = flag("to", dates[dates.length - 1]);
  const current = loadSnapshotSet(source, currentDate);
  const previous = loadSnapshotSet(source, previousDate);
  const scores = new Map([...current].map(([id, obs]) => [id, scoreObservation(obs)]));
  const previousScores = new Map([...previous].map(([id, obs]) => [id, scoreObservation(obs)]));
  const sample = [...current.values()][0]?.sample ?? false;

  const brief = buildBrief({ source, sample, from: previousDate, to: currentDate, current, previous, scores, previousScores });
  writeText(p("data/briefs", source, `${currentDate}.md`), brief.markdown);
  writeJson(p("data/briefs", source, `${currentDate}.json`), brief.json);

  console.log(brief.markdown);
  console.log(`\nWrote data/briefs/${source}/${currentDate}.md`);
  return brief;
}

async function cmdVerify() {
  const registry = loadRegistry();
  console.log(`Verifying program addresses on ${process.env.SOLANA_RPC_URL ? "custom RPC" : "mainnet-beta"}…`);
  const rows = await verifyRegistryPrograms(registry, { log: (m) => console.log(m) });
  const ok = rows.filter((row) => row.verified).length;
  console.log(`\n${ok}/${rows.length} programs verified. Wrote data/verified-programs.json`);
}

function cmdList() {
  const registry = loadRegistry();
  console.log(`Registry: ${registry.projects.length} projects (updated ${registry.updated ?? "unknown"})\n`);
  console.log("  id             name              category        org                       programs");
  for (const proj of registry.projects) {
    console.log(
      `  ${proj.id.padEnd(14)} ${proj.name.padEnd(17)} ${proj.category.padEnd(15)} ${String(proj.org ?? "—").padEnd(25)} ${proj.programs.length}`
    );
  }
}

function cmdServe() {
  const port = num(flag("port")) ?? 4173;
  const dir = flag("dir", p("site"));
  serve({ dir, port });
}

function usage() {
  console.log(`Startup Index — open index of Solana startups

Usage: node src/cli.js <command> [flags]

Commands
  demo                 Index fixtures for both weeks, build feed, cards and site
  index                Collect snapshots      --source live|fixtures  --date YYYY-MM-DD
                                              --limit n  --max-repos n  --projects id,id  --refresh
  feed                 Weekly shipped-work diff between the two latest snapshot dates
                                              --source  --from  --to
  cards                Write one research card per project -> data/cards/<source>/
  brief                Build the sellable brief -> data/briefs/<source>/<to>.md
                                              --source  --from  --to
  build                Cards + feed + static site -> site/   --out <dir>
  serve                Serve the built site       --port 4173  --dir site
  verify               Confirm registry program addresses exist and are executable on chain
  list                 Print the registry

Environment
  GITHUB_TOKEN         Raises the GitHub API limit (60/hr anonymous is enough for ~4 projects)
  SOLANA_RPC_URL       Custom RPC endpoint

Methodology v${methodologySummary().version}`);
}

async function main() {
  const command = argv[0] ?? "help";
  switch (command) {
    case "demo":
      await cmdDemo();
      break;
    case "index":
      await cmdIndex();
      break;
    case "feed":
      cmdFeed();
      break;
    case "cards":
      cmdCards();
      break;
    case "brief":
      cmdBrief();
      break;
    case "build":
      cmdBuild();
      break;
    case "serve":
      cmdServe();
      break;
    case "verify":
      await cmdVerify();
      break;
    case "list":
      cmdList();
      break
    default:
      usage();
  }
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  main().catch((err) => {
    console.error(`\nError: ${err.message}`);
    process.exitCode = 1;
  });
}
