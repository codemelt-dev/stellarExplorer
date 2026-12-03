import "server-only";
import { activeNetworkId } from "../network";
import { limiter } from "./limit";
import { countRead, type ReadKind } from "./readCounts";

// two stores behind one login: ClickHouse holds history, the API (PostgREST)
// holds current state
const CLICKHOUSE_URL = process.env.INDEXER_CLICKHOUSE_URL;
const API_URL = process.env.INDEXER_API_URL;
const USER = process.env.INDEXER_USER;
const PASSWORD = process.env.INDEXER_PASSWORD;

const configured = Boolean(CLICKHOUSE_URL && API_URL && USER && PASSWORD);

function authorization(): string {
  return "Basic " + Buffer.from(`${USER}:${PASSWORD}`).toString("base64");
}

/** The indexer only has pubnet. Testnet and unconfigured deploys stay on Horizon. */
export async function indexerActive(): Promise<boolean> {
  return configured && (await activeNetworkId()) === "mainnet";
}

// the login allows 16 queries at once, shared by every server that uses it
// (prod, previews, dev). One process takes at most this many, the rest wait
const inFlight = limiter(6);
const BUSY_RETRY_MS = 400;

/**
 * Read-only ClickHouse query, rows as objects. Values go in `params` and bind
 * to {name:Type} placeholders. Never build sql from user input.
 */
export async function chQuery<T>(
  sql: string,
  params: Record<string, string | number> = {},
): Promise<T[]> {
  const url = new URL(CLICKHOUSE_URL!);
  url.searchParams.set("database", "stellar");
  url.searchParams.set("default_format", "JSONEachRow");
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(`param_${name}`, String(value));
  }
  const send = () =>
    inFlight(async () => {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: authorization() },
        body: sql,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      return { res, text: await res.text() };
    });
  let { res, text } = await send();
  // other servers on the login took every slot: one more try a moment later
  if (!res.ok && text.includes("TOO_MANY_SIMULTANEOUS_QUERIES")) {
    await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
    ({ res, text } = await send());
  }
  if (!res.ok) {
    throw new Error(`ClickHouse ${res.status}: ${text.slice(0, 200)}`);
  }
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T);
}

/**
 * Rows of one API view. `query` is PostgREST syntax: filters like
 * { contract_id: "eq.C..." } plus select / order / limit.
 */
export async function apiGet<T>(view: string, query: Record<string, string>): Promise<T[]> {
  const url = new URL(`${API_URL}/${view}`);
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  const res = await fetch(url, {
    headers: { Authorization: authorization(), "Accept-Profile": "api" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`Indexer API ${view} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  return (await res.json()) as T[];
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

// no answer at all, or a list with nothing in it
const nothing = (value: unknown) => value == null || (Array.isArray(value) && value.length === 0);

/**
 * Indexer first, the old source (Horizon or RPC) when it is off, fails, or
 * returns null. Null means the index has no record, so data it lacks
 * (testnet, a ledger not ingested yet) still resolves.
 * `anyNetwork` is for mainnet facts shown on every network (home stats). It
 * skips the network cookie, so those pages can stay static.
 *
 * One line per read in every environment, the request accounting reviewers
 * look at, and the same count at /api/metrics by `read`. It names who answered:
 *   index             the index had the data
 *   index, not found  the index answered that nothing exists at that address
 *                     or id, and no other source had it either
 *   other source      the index didn't have it, or failed, and the old source answered
 *   failed            the index failed and nothing else answered
 */
export async function withIndexer<T>(
  label: string,
  fromIndexer: () => Promise<T | null>,
  fallback: () => Promise<T>,
  { anyNetwork = false, read = "other" }: { anyNetwork?: boolean; read?: ReadKind } = {},
): Promise<T> {
  if (!(anyNetwork ? configured : await indexerActive())) return fallback();
  const started = Date.now();
  let failure: string | null = null;
  try {
    const result = await fromIndexer();
    if (result !== null) {
      console.info(`[indexer] ${label}: index ${Date.now() - started}ms`);
      countRead(read, "index");
      return result;
    }
  } catch (error) {
    failure = reason(error);
  }
  const why = failure === null ? "not in the index" : `index error: ${failure}`;
  let other: T;
  try {
    other = await fallback();
  } catch (error) {
    console.warn(`[indexer] ${label}: failed, ${why}; other source error: ${reason(error)}`);
    countRead(read, "failed");
    throw error;
  }
  if (!nothing(other)) {
    // the one case where the page shows data that isn't from the index
    console.warn(`[indexer] ${label}: other source, ${why}`);
    countRead(read, "other_source");
  } else if (failure === null) {
    console.info(`[indexer] ${label}: index ${Date.now() - started}ms, not found`);
    countRead(read, "not_found");
  } else {
    console.warn(`[indexer] ${label}: failed, ${why}`);
    countRead(read, "failed");
  }
  return other;
}

/**
 * For data only the indexer has: null when it is off or fails, logged the
 * same way as withIndexer.
 */
export async function indexerRead<T>(
  label: string,
  load: () => Promise<T>,
  { read = "other" }: { read?: ReadKind } = {},
): Promise<T | null> {
  if (!(await indexerActive())) return null;
  const started = Date.now();
  try {
    const result = await load();
    console.info(`[indexer] ${label}: index ${Date.now() - started}ms${result == null ? ", not found" : ""}`);
    countRead(read, result == null ? "not_found" : "index");
    return result;
  } catch (error) {
    console.warn(`[indexer] ${label}: failed, index error: ${reason(error)}`);
    countRead(read, "failed");
    return null;
  }
}
