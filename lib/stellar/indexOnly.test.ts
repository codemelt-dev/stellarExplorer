import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  for (const [key, value] of Object.entries({
    INDEXER_CLICKHOUSE_URL: "https://clickhouse.test.invalid/query",
    INDEXER_API_URL: "https://api.test.invalid",
    INDEXER_USER: "user",
    INDEXER_PASSWORD: "password",
  }))
    vi.stubEnv(key, value);
  return { network: "mainnet" as "mainnet" | "testnet", horizonCalls: 0, horizonAssets: [] as unknown[] };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("./network", async () => {
  const { getNetwork } = await import("./config");
  return {
    activeNetworkId: async () => state.network,
    activeNetwork: async () => getNetwork(state.network),
  };
});
// any read that reaches Horizon is counted; only the asset search gets an answer
vi.mock("./horizon", () => ({
  horizon: async () => {
    state.horizonCalls++;
    const query = {
      forCode: () => query,
      forIssuer: () => query,
      order: () => query,
      limit: () => query,
      call: async () => ({ records: state.horizonAssets }),
    };
    return { assets: () => query };
  },
}));

import { searchAssetsByCode } from "./assets";
import { getAccountOperations } from "./accounts";

const CIRCLE = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const OTHER = "GAVU7F5JQFKGWNJXAEML466TBS6J6APVWRWOVN5KWOTPBPMRFJF2NX5Y";
const ACCOUNT = "GBTB3MJPQKPIWLYX34IKBE7ENT46ZDVQGPAVHGBDOMNA4HP6Q2KKJFLH";

const assetRow = (asset: string, holders: number, trustlines: number) => ({
  asset,
  holders,
  trustlines,
  supply: "1000",
  ledger: 65_000_000,
  computed_at: "2026-12-09 00:15:00",
});

const opRow = (ledger: number) => ({
  ledger_sequence: ledger,
  tx_index: 1,
  op_id: String(BigInt(ledger) * 4294967296n + 4097n),
  op_index: 0,
  type: 11,
  type_name: "bump_sequence",
  source_account: ACCOUNT,
  source_account_muxed: "",
  details: { bump_to: "158325572705989491" },
  successful: 1,
  closed_ts: 1_765_238_400,
});

/** One ClickHouse answer per query, picked by the table it reads. */
type Answers = Record<string, unknown[] | "down">;

let queries: Array<{ sql: string; params: URLSearchParams }>;

function indexAnswers(answers: Answers) {
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.origin !== "https://clickhouse.test.invalid") throw new Error(`Unexpected request: ${url.origin}`);
    const sql = String(init?.body);
    queries.push({ sql, params: url.searchParams });
    const table = Object.keys(answers).find((name) => sql.includes(`FROM ${name}`));
    if (!table) throw new Error(`Unexpected query: ${sql.slice(0, 80)}`);
    const rows = answers[table];
    if (rows === "down") return new Response("down", { status: 503 });
    return new Response(rows.map((row) => JSON.stringify(row)).join("\n"), { status: 200 });
  });
}

beforeEach(() => {
  state.network = "mainnet";
  state.horizonCalls = 0;
  state.horizonAssets = [];
  queries = [];
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("asset code search", () => {
  it("reads the index on mainnet, most held first, and never asks Horizon", async () => {
    indexAnswers({
      assets: [assetRow(`USDC:${CIRCLE}`, 742_955, 2_632_932), assetRow(`USDC:${OTHER}`, 3_095, 3_570)],
    });

    expect(await searchAssetsByCode("USDC")).toEqual([
      { code: "USDC", issuer: CIRCLE, trustlines: 2_632_932 },
      { code: "USDC", issuer: OTHER, trustlines: 3_570 },
    ]);
    expect(queries).toHaveLength(1);
    expect(queries[0].params.get("param_prefix")).toBe("USDC:");
    expect(queries[0].sql).toContain("ORDER BY holders DESC");
    expect(state.horizonCalls).toBe(0);
  });

  it("narrows to one issuer when the search names it", async () => {
    indexAnswers({ assets: [assetRow(`USDC:${CIRCLE}`, 742_955, 2_632_932)] });

    expect(await searchAssetsByCode("USDC", CIRCLE)).toEqual([
      { code: "USDC", issuer: CIRCLE, trustlines: 2_632_932 },
    ]);
    expect(queries[0].params.get("param_asset")).toBe(`USDC:${CIRCLE}`);
    expect(state.horizonCalls).toBe(0);
  });

  it("finds nothing when the index has no such code", async () => {
    indexAnswers({ assets: [] });

    expect(await searchAssetsByCode("ZZZ")).toEqual([]);
    expect(state.horizonCalls).toBe(0);
  });

  it("finds nothing when the index is down, without turning to Horizon", async () => {
    indexAnswers({ assets: "down" });

    expect(await searchAssetsByCode("USDC")).toEqual([]);
    expect(state.horizonCalls).toBe(0);
  });

  it("asks Horizon on testnet, where there is no index", async () => {
    state.network = "testnet";
    state.horizonAssets = [{ asset_code: "USDC", asset_issuer: CIRCLE, accounts: { authorized: 42 } }];
    indexAnswers({});

    expect(await searchAssetsByCode("USDC")).toEqual([{ code: "USDC", issuer: CIRCLE, trustlines: 42 }]);
    expect(queries).toHaveLength(0);
    expect(state.horizonCalls).toBe(1);
  });
});

describe("account history", () => {
  const activity = [
    { ledger_sequence: 65_000_002, tx_index: 1, roles: 0 },
    { ledger_sequence: 65_000_001, tx_index: 1, roles: 0 },
  ];
  const hashes = [
    { ledger_sequence: 65_000_002, tx_index: 1, tx_hash: "ab".repeat(32) },
    { ledger_sequence: 65_000_001, tx_index: 1, tx_hash: "cd".repeat(32) },
  ];

  it("ends where the index ends: no older page, and Horizon isn't asked", async () => {
    indexAnswers({
      account_activity: activity,
      operations: [opRow(65_000_002), opRow(65_000_001)],
      transactions: hashes,
    });

    const page = await getAccountOperations(ACCOUNT, { limit: 10 });

    expect(page.records.map((r) => r.transaction_hash)).toEqual(["ab".repeat(32), "cd".repeat(32)]);
    expect(page.hasOlder).toBe(false);
    expect(page.hasNewer).toBe(false);
    expect(state.horizonCalls).toBe(0);
  });

  it("offers an older page while the index has more", async () => {
    indexAnswers({
      account_activity: activity,
      operations: [opRow(65_000_002), opRow(65_000_001)],
      transactions: hashes,
    });

    const page = await getAccountOperations(ACCOUNT, { limit: 2 });

    expect(page.records).toHaveLength(2);
    expect(page.hasOlder).toBe(true);
    expect(page.nextCursor).toBe(opRow(65_000_001).op_id);
    expect(state.horizonCalls).toBe(0);
  });
});
