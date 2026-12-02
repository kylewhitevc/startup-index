/**
 * Reachability check for a project's product site.
 *
 * Deliberately conservative: only an explicit 404/410 counts as down. Blocks,
 * rate limits, timeouts and DNS problems from this machine return null
 * (unknown), because publishing "site is down" about a real company on the
 * strength of one blocked request would be a false claim.
 */
export async function checkSite(url) {
  if (!url) return { up: null, status: null, error: "no site in registry" };
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; startup-index/1.0)" },
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) return { up: true, status: res.status, error: null };
    if (res.status === 404 || res.status === 410) return { up: false, status: res.status, error: `HTTP ${res.status}` };
    return { up: null, status: res.status, error: `HTTP ${res.status} (not treated as down)` };
  } catch (err) {
    return { up: null, status: null, error: `unreachable from indexer: ${err.message}` };
  }
}
