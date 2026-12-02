import { readJson, writeJson, p, mapLimit, daysAgoISO } from "../lib/io.js";
import { makeObservation, prove, summarizing } from "../lib/observation.js";

const API = "https://api.github.com";
const CACHE_DIR = p(".cache/github");
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/** Repos smaller than this are stubs (.github pages, rehearsal sandboxes), not the product. */
const MIN_REPO_KB = 64;

let rateLimited = false;

function headers() {
  const h = {
    accept: "application/vnd.github+json",
    "user-agent": "startup-index/1.0 (+https://github.com)",
    "x-github-api-version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) h.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

function cacheKey(pathname) {
  return pathname.replace(/[^a-zA-Z0-9]+/g, "_").slice(0, 180) + ".json";
}

/** GET a GitHub API path with an on-disk TTL cache. Never throws. */
async function gh(pathname, { refresh = false } = {}) {
  if (rateLimited) return { ok: false, status: 0, error: "skipped: rate limit already hit this run", rateLimited: true };

  const file = p(".cache/github", cacheKey(pathname));
  if (!refresh) {
    const cached = readJson(file);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { ok: true, data: cached.data, cached: true };
  }

  try {
    const res = await fetch(API + pathname, { headers: headers(), signal: AbortSignal.timeout(20000) });
    if (res.status === 404) return { ok: false, status: 404, error: "not found" };
    if (res.status === 403 || res.status === 429) {
      const remaining = res.headers.get("x-ratelimit-remaining");
      const reset = res.headers.get("x-ratelimit-reset");
      rateLimited = remaining === "0";
      return {
        ok: false,
        status: res.status,
        error: `rate limited (remaining ${remaining ?? "?"}, reset ${reset ?? "?"})`,
        rateLimited: true,
      };
    }
    if (!res.ok) return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    const data = await res.json();
    writeJson(file, { at: Date.now(), data });
    return { ok: true, data };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  }
}

/**
 * Collect repository activity for one project. Returns a snapshot even when
 * GitHub is unreachable: the failure is recorded in provenance, never guessed at.
 */
export async function collectGithub({ project, date, maxRepos = 3, refresh = false, sinceDays = 90, log = () => {} }) {
  const obs = makeObservation({ project, date, source: "live", sample: false });
  const since = daysAgoISO(sinceDays);

  if (!project.org) {
    obs.code.error = "no GitHub org in registry";
    prove(obs, "code", "github", false, obs.code.error);
    return obs;
  }

  let kind = "orgs";
  let orgRes = await gh(`/orgs/${project.org}`, { refresh });
  if (!orgRes.ok && orgRes.status === 404) {
    kind = "users";
    orgRes = await gh(`/users/${project.org}`, { refresh });
  }
  if (!orgRes.ok) {
    obs.code.error = orgRes.error;
    prove(obs, "code", "github", false, orgRes.error);
    return obs;
  }

  const reposPath =
    kind === "orgs"
      ? `/orgs/${project.org}/repos?per_page=100&sort=pushed&direction=desc&type=public`
      : `/users/${project.org}/repos?per_page=100&sort=pushed&direction=desc`;
  const reposRes = await gh(reposPath, { refresh });
  if (!reposRes.ok) {
    obs.code.error = reposRes.error;
    prove(obs, "code", "github", false, reposRes.error);
    return obs;
  }

  // Forks and stub repos are not the product. Counting them would read as
  // "the team stopped shipping" when in fact the code just lives elsewhere.
  const candidates = (reposRes.data ?? [])
    .filter((repo) => !repo.fork && (repo.size ?? 0) >= MIN_REPO_KB)
    .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))
    .slice(0, maxRepos);

  if (!candidates.length) {
    obs.code.error = `no product repository found in ${project.org}`;
    prove(obs, "code", "github", false, obs.code.error);
    return obs;
  }

  const rows = await mapLimit(candidates, 4, async (repo) => {
    const commitsRes = await gh(
      `/repos/${project.org}/${repo.name}/commits?since=${encodeURIComponent(since)}&per_page=100`,
      { refresh }
    );
    const commits = commitsRes.ok ? commitsRes.data ?? [] : [];
    const releasesRes = await gh(`/repos/${project.org}/${repo.name}/releases?per_page=100`, { refresh });
    const releases = releasesRes.ok ? releasesRes.data ?? [] : [];
    const inWindow = releases.filter((r) => r.published_at && new Date(r.published_at) >= new Date(since));

    return {
      name: repo.name,
      url: repo.html_url,
      language: repo.language ?? null,
      stars: repo.stargazers_count ?? 0,
      archived: Boolean(repo.archived),
      pushedAt: repo.pushed_at ?? null,
      commits90d: commits.length,
      commitsCapped: commitsRes.ok && commits.length === 100,
      authors: [...new Set(commits.map((c) => c.author?.login).filter(Boolean))],
      releases90d: inWindow.length,
      latestRelease: releases[0]?.tag_name ?? null,
      latestReleaseAt: releases[0]?.published_at ?? null,
      errors: [commitsRes, releasesRes].filter((r) => !r.ok).map((r) => r.error),
    };
  });

  const contributors = new Set(rows.flatMap((row) => row.authors));
  const latest = rows
    .filter((row) => row.latestReleaseAt)
    .sort((a, b) => new Date(b.latestReleaseAt) - new Date(a.latestReleaseAt))[0];

  obs.code.ok = true;
  obs.code.repos = rows.map(({ authors, errors, ...rest }) => ({ ...rest, errors }));
  obs.code.totals = {
    stars: rows.reduce((sum, row) => sum + row.stars, 0),
    commits90d: rows.reduce((sum, row) => sum + row.commits90d, 0),
    contributors90d: contributors.size,
    releases90d: rows.reduce((sum, row) => sum + row.releases90d, 0),
    totalRepos: rows.length,
    activeRepos: rows.filter((row) => row.commits90d > 0).length,
    archivedRepos: rows.filter((row) => row.archived).length,
  };
  obs.shipped.latestRelease = latest?.latestRelease ?? null;
  obs.shipped.latestReleaseAt = latest?.latestReleaseAt ?? null;

  const partial = rows.flatMap((row) => row.errors);
  prove(obs, "code", "github", true, partial.length ? `partial: ${partial[0]}` : `top ${rows.length} repos by push date`);
  log(`  ${project.id}: ${rows.length} repos, ${obs.code.totals.commits90d} commits/90d`);

  return summarizing(obs);
}

/** Reset the per-run rate-limit latch (used by tests and repeated CLI calls). */
export function resetRateLimit() {
  rateLimited = false;
}
