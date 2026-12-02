import { readJson, p } from "./io.js";

const ID_RE = /^[a-z0-9][a-z0-9-]{1,40}$/;

/**
 * Load and validate the editorial registry. Fails loudly: a malformed registry
 * would otherwise produce a silently wrong index.
 */
export function loadRegistry(file = p("data/registry.json")) {
  const raw = readJson(file);
  if (!raw) throw new Error(`Registry not found or not valid JSON: ${file}`);
  if (!Array.isArray(raw.projects)) throw new Error("Registry is missing a projects array");

  const seen = new Set();
  const projects = raw.projects.map((entry, i) => {
    if (!entry || typeof entry !== "object") throw new Error(`Project #${i} is not an object`);
    if (!ID_RE.test(entry.id ?? "")) throw new Error(`Project #${i} has an invalid id: ${entry.id}`);
    if (seen.has(entry.id)) throw new Error(`Duplicate project id: ${entry.id}`);
    seen.add(entry.id);
    if (!entry.name) throw new Error(`Project ${entry.id} is missing a name`);

    const founders = Array.isArray(entry.founders) ? entry.founders : [];
    return {
      id: entry.id,
      name: entry.name,
      ticker: entry.ticker ?? null,
      category: entry.category ?? "unclassified",
      site: entry.site ?? null,
      org: entry.github?.org ?? null,
      programs: Array.isArray(entry.programs) ? entry.programs.filter(Boolean) : [],
      founders,
      notes: entry.notes ?? null,
    };
  });

  return { schema: raw.schema ?? 1, updated: raw.updated ?? null, note: raw.note ?? null, projects };
}

export function selectProjects(registry, { ids = null, limit = null } = {}) {
  let list = registry.projects;
  if (ids?.length) {
    const wanted = new Set(ids.map((s) => s.trim()).filter(Boolean));
    list = list.filter((proj) => wanted.has(proj.id));
    const missing = [...wanted].filter((id) => !list.some((proj) => proj.id === id));
    if (missing.length) throw new Error(`Unknown project id(s): ${missing.join(", ")}`);
  }
  return limit ? list.slice(0, limit) : list;
}

/** Founder block shared by every source, so the shape never drifts. */
export function founderBlock(project) {
  const founders = project.founders ?? [];
  return {
    known: founders.length > 0,
    count: founders.length,
    priors: founders.flatMap((f) =>
      (f.prior ?? []).map((prior) => ({
        name: prior.name,
        status: prior.status ?? "unknown",
        year: prior.year ?? null,
        founder: f.name,
      }))
    ),
    names: founders.map((f) => f.name),
    source: founders.length ? founders.map((f) => f.source).filter(Boolean)[0] ?? "registry" : null,
  };
}
