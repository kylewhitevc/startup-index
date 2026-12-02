import { writeJson, p } from "../lib/io.js";

const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";

/** Accounts that can legitimately own an executable program. */
const PROGRAM_LOADERS = new Set([
  "BPFLoaderUpgradeab1e11111111111111111111111",
  "BPFLoader2111111111111111111111111111111111",
  "BPFLoader1111111111111111111111111111111111",
]);

export function rpcUrl() {
  return process.env.SOLANA_RPC_URL || DEFAULT_RPC;
}

async function rpc(method, params) {
  const res = await fetch(rpcUrl(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
  const body = await res.json();
  if (body.error) throw new Error(body.error.message || "RPC error");
  return body.result;
}

/**
 * Confirm that an address is a real, executable program on mainnet, and measure
 * how recently it was touched. A program that does not exist is reported as
 * unverified rather than failed — an unknown address and a dead program are
 * different facts.
 */
export async function inspectProgram(address) {
  try {
    const info = await rpc("getAccountInfo", [address, { encoding: "base64", commitment: "confirmed" }]);
    const value = info?.value;
    if (!value) {
      return {
        address,
        exists: false,
        verified: false,
        executable: false,
        owner: null,
        recentSignatures: 0,
        activityWithin90d: false,
        lastActivityAt: null,
        error: "account not found",
      };
    }

    let signatures = [];
    let sigError = null;
    try {
      signatures = (await rpc("getSignaturesForAddress", [address, { limit: 1000 }])) ?? [];
    } catch (err) {
      sigError = err.message;
    }

    const times = signatures.map((s) => s.blockTime).filter((t) => typeof t === "number");
    const lastActivityAt = times.length ? new Date(Math.max(...times) * 1000).toISOString() : null;
    const cutoff = Date.now() / 1000 - 90 * 86400;
    const within90d = times.filter((t) => t >= cutoff).length;

    return {
      address,
      exists: true,
      verified: Boolean(value.executable) && PROGRAM_LOADERS.has(value.owner),
      executable: Boolean(value.executable),
      owner: value.owner ?? null,
      recentSignatures: signatures.length,
      signaturesWithin90d: within90d,
      activityWithin90d: lastActivityAt ? new Date(lastActivityAt).getTime() > Date.now() - 90 * 86400000 : false,
      lastActivityAt,
      error: sigError,
    };
  } catch (err) {
    return {
      address,
      exists: null,
      verified: false,
      executable: null,
      owner: null,
      recentSignatures: 0,
      activityWithin90d: false,
      lastActivityAt: null,
      error: err.message,
    };
  }
}

/** Verify every program address in the registry; never overwrites a good row with an error. */
export async function verifyRegistryPrograms(registry, { outFile = p("data/verified-programs.json"), log = () => {} } = {}) {
  const previous = (await import("../lib/io.js")).readJson(outFile, { programs: {} }) ?? { programs: {} };
  const results = { ...(previous.programs ?? {}) };
  const rows = [];

  for (const project of registry.projects) {
    for (const address of project.programs) {
      const info = await inspectProgram(address);
      const key = `${project.id}:${address}`;
      const prior = results[key];
      const record = { project: project.id, ...info, checkedAt: new Date().toISOString() };
      // Keep the last good confirmation if this run merely failed to reach RPC.
      if (info.exists === null && prior?.verified) {
        results[key] = prior;
        rows.push({ ...prior, stale: true, project: project.id });
      } else {
        results[key] = record;
        rows.push(record);
      }
      log(`  ${info.verified ? "ok  " : "FAIL"} ${project.id} ${address.slice(0, 8)}… ${info.error ?? ""}`);
    }
  }

  // The registry is the source of truth: drop confirmations for addresses that
  // are no longer listed, so a removed or corrected address cannot linger.
  const valid = new Set(registry.projects.flatMap((proj) => proj.programs.map((address) => `${proj.id}:${address}`)));
  for (const key of Object.keys(results)) if (!valid.has(key)) delete results[key];

  writeJson(outFile, { updatedAt: new Date().toISOString(), rpc: rpcUrl(), programs: results });
  return rows;
}
