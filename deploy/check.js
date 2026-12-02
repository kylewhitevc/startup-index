#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Refuse to publish a build made from the synthetic dataset.
 *
 * The fixture set exists to exercise the pipeline. Publishing it would put
 * invented activity numbers next to the names of real companies, which is the
 * one mistake this project cannot recover from.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const candidates = ["site-live/api/index.json", "site/api/index.json"];

const target = process.argv[2] ?? candidates.find((file) => fs.existsSync(path.join(root, file)));

if (!target || !fs.existsSync(path.join(root, target))) {
  console.error("No built site found. Run: node src/cli.js build --source live --out site-live");
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(path.join(root, target), "utf8"));
const pages = fs.existsSync(path.join(root, path.dirname(target), "..", "index.html"));

if (data.sample) {
  console.error(`Refusing to deploy: ${target} is sample data (${data.projects?.length ?? 0} projects).`);
  console.error("The synthetic fixtures must never be published against real company names.");
  console.error("Index live data first: node src/cli.js index --source live");
  process.exit(1);
}

if (!data.date) {
  console.error(`Refusing to deploy: ${target} has no snapshot date.`);
  process.exit(1);
}

console.log(`Deploy check passed: ${target} — source ${data.source}, snapshot ${data.date}, ${data.projects?.length ?? 0} projects, methodology v${data.methodology?.version}.`);
if (!pages) console.warn("Warning: no index.html beside the API directory; is the build complete?");
