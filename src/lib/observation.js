import { founderBlock } from "./registry.js";

/**
 * A snapshot is the only thing sources are allowed to produce. Live collection
 * and the synthetic fixture set both fill this shape, which keeps scoring,
 * cards and the weekly feed source-agnostic.
 */
export function makeObservation({ project, date, source, sample }) {
  return {
    schema: 1,
    project: {
      id: project.id,
      name: project.name,
      ticker: project.ticker,
      category: project.category,
      site: project.site,
      org: project.org ?? null,
    },
    date,
    generatedAt: new Date().toISOString(),
    source,
    sample,
    founder: founderBlock(project),
    code: {
      org: project.org ?? null,
      ok: false,
      error: null,
      repos: [],
      totals: {
        stars: 0,
        commits90d: 0,
        contributors90d: 0,
        releases90d: 0,
        totalRepos: 0,
        activeRepos: 0,
        archivedRepos: 0,
      },
    },
    programs: [],
    shipped: {
      releases90d: 0,
      latestRelease: null,
      latestReleaseAt: null,
      activePrograms: 0,
      siteUp: null,
    },
    provenance: [],
  };
}

/** Record where a field came from, and whether that source actually answered. */
export function prove(obs, field, source, ok, note = null) {
  obs.provenance.push({ field, source, ok, note });
}

export function summarizing(obs) {
  const verified = obs.programs.filter((prog) => prog.verified).length;
  obs.shipped.releases90d = obs.code.totals.releases90d;
  obs.shipped.activePrograms = obs.programs.filter((prog) => prog.activityWithin90d).length;
  obs.discovery = {
    verifiedPrograms: verified,
    programsChecked: obs.programs.length,
  };
  return obs;
}
