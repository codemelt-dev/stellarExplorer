import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { Asset, Horizon, Networks } from "@stellar/stellar-sdk";
import { horizon } from "./horizon";
import { fetchTomlOrgInfo } from "./toml";
import { NotFoundError } from "./transactions";
import { assetKey, fromAssetKey, type AssetIdentity } from "./assetId";
import { indexerActive, indexerRead, withIndexer } from "./indexer/client";
import { indexedPricePools } from "./indexer/prices";
import { buildPriceBook, orderBookPrice } from "./prices";
import {
  type AssetType,
  indexedAsset,
  indexedAssets,
  indexedAssetsByCode,
  indexedHolderLinks,
  indexedListedAssets,
  indexedToken,
  indexedTokenActivity,
  indexedTopHolders,
  indexedXlmPrice,
  type IndexedAsset,
  type IndexedHolder,
  type IndexedHolderLink,
} from "./indexer/assets";

export type AssetRecord = Horizon.ServerApi.AssetRecord;

/** An issued asset found by its code. */
export interface AssetMatch {
  code: string;
  issuer: string;
  trustlines: number;
}

const MATCHES = 10;

/** Assets with a code, most held first: the index on mainnet, Horizon where there is none. */
export const searchAssetsByCode = cache(async (code: string, issuer?: string): Promise<AssetMatch[]> => {
  if (await indexerActive()) {
    const found = await indexerRead(`asset search ${code}`, () => indexedAssetsByCode(code, issuer, MATCHES));
    return (found ?? []).map((a) => ({
      code,
      issuer: a.asset.slice(code.length + 1),
      trustlines: a.trustlines,
    }));
  }
  try {
    let query = (await horizon()).assets().forCode(code).order("desc").limit(MATCHES);
    if (issuer) query = query.forIssuer(issuer);
    const page = await query.call();
    return page.records.map((r) => ({
      code: r.asset_code,
      issuer: r.asset_issuer,
      trustlines: r.accounts.authorized,
    }));
  } catch {
    return [];
  }
});

/** From the indexer's daily snapshot of the ledger state (about 00:15 UTC). */
export interface SnapshotAsset {
  source: "snapshot";
  identity: AssetIdentity;
  /** Accounts and contracts with a positive balance. */
  holders: number;
  /** Every trustline, zero balances included. XLM: every account. */
  trustlines: number;
  /** Base units as a digit string: stroops for lumens and issued assets. */
  supply: string;
  ledger: number;
  /** Unix seconds. */
  takenAt: number;
}

/** Live from Horizon, which counts trustlines but not holders. */
export interface HorizonAsset {
  source: "horizon";
  identity: AssetIdentity;
  trustlines: number;
  /** Base units as a digit string. */
  supply: string;
}

export type AssetSummary = SnapshotAsset | HorizonAsset;

function snapshotAsset(identity: AssetIdentity, a: IndexedAsset): SnapshotAsset {
  return {
    source: "snapshot",
    identity,
    holders: a.holders,
    trustlines: a.trustlines,
    supply: a.supply,
    ledger: a.ledger,
    takenAt: a.takenAt,
  };
}

export interface AssetDirectoryPage {
  rows: SnapshotAsset[];
  /** Rank of the first row, 1-based. */
  firstRank: number;
  nextCursor: string | null;
}

const DIRECTORY_PAGE = 50;

/**
 * Assets ranked by holders, from the indexer, all of them or one `type`. Null
 * where there is none (testnet); throws when it is there but fails.
 * `cursor` is "<rank>.<holders>.<asset key>" of the last row shown.
 */
export async function getAssetDirectory(cursor?: string, type?: AssetType): Promise<AssetDirectoryPage | null> {
  if (!(await indexerActive())) return null;
  let after: { rank: number; holders: number; asset: string } | null = null;
  if (cursor) {
    const [rank, holders, ...rest] = cursor.split(".");
    after = { rank: Number(rank), holders: Number(holders), asset: rest.join(".") };
    if (!Number.isInteger(after.rank) || !Number.isInteger(after.holders) || !after.asset) {
      after = null;
    }
  }
  const found = await indexedAssets(after, DIRECTORY_PAGE, type);
  const firstRank = (after?.rank ?? 0) + 1;
  const rows: SnapshotAsset[] = [];
  for (const a of found) {
    const identity = fromAssetKey(a.asset);
    if (identity) rows.push(snapshotAsset(identity, a));
  }
  const last = found[found.length - 1];
  return {
    rows,
    firstRank,
    nextCursor:
      found.length === DIRECTORY_PAGE
        ? `${firstRank + found.length - 1}.${last.holders}.${last.asset}`
        : null,
  };
}

// "123.45" -> 1234500000n. Horizon amounts always carry up to 7 decimals
function toStroops(amount: string | undefined): bigint {
  if (!amount) return 0n;
  const [int = "0", frac = ""] = amount.split(".");
  return BigInt(int + frac.padEnd(7, "0").slice(0, 7));
}

async function horizonAsset(identity: AssetIdentity): Promise<HorizonAsset> {
  // Horizon has no record for lumens, and Soroban-only tokens aren't assets to it
  if (identity.kind !== "issued") throw new NotFoundError("Asset");
  const page = await (await horizon())
    .assets()
    .forCode(identity.code)
    .forIssuer(identity.issuer)
    .limit(1)
    .call();
  const record = page.records[0] as
    | (AssetRecord & {
        accounts?: Record<string, number>;
        balances?: Record<string, string>;
        claimable_balances_amount?: string;
        liquidity_pools_amount?: string;
        contracts_amount?: string;
      })
    | undefined;
  if (!record) throw new NotFoundError("Asset");
  const trustlines = Object.values(record.accounts ?? {}).reduce((a, b) => a + Number(b), 0);
  const supply =
    Object.values(record.balances ?? {}).reduce((sum, b) => sum + toStroops(b), 0n) +
    toStroops(record.claimable_balances_amount) +
    toStroops(record.liquidity_pools_amount) +
    toStroops(record.contracts_amount);
  return { source: "horizon", identity, trustlines, supply: supply.toString() };
}

/** Holders and supply of one asset: indexer on mainnet, Horizon otherwise. Throws NotFoundError. */
export const getAsset = cache(async (identity: AssetIdentity): Promise<AssetSummary> =>
  withIndexer<AssetSummary>(
    `asset ${identity.kind === "issued" ? identity.code : identity.kind}`,
    async () => {
      const found = await indexedAsset(assetKey(identity));
      return found ? snapshotAsset(identity, found) : null;
    },
    () => horizonAsset(identity),
  ),
);

/** Address of the contract that represents a classic asset on Soroban. It exists once someone deploys it. */
export function assetContractId(identity: AssetIdentity, passphrase: string): string | null {
  try {
    if (identity.kind === "native") return Asset.native().contractId(passphrase);
    if (identity.kind === "issued") {
      return new Asset(identity.code, identity.issuer).contractId(passphrase);
    }
    return identity.contractId;
  } catch {
    return null;
  }
}

export type { IndexedHolder as AssetHolder };

/** Largest holders, indexer only. Null where there is no indexer or it failed. */
export const getTopHolders = cache(
  (identity: AssetIdentity, limit = 100): Promise<IndexedHolder[] | null> =>
    indexerRead("top holders", () => indexedTopHolders(assetKey(identity), limit)),
);

/** Holders and supply of a Soroban-only token, indexer only. Null when off, failed or not indexed. */
export const getToken = cache((contractId: string) =>
  indexerRead("token", () => indexedToken(contractId), { read: "token" }),
);

export type { IndexedHolderLink as HolderLink };

/**
 * How far back transfers between top holders count as a link. With the full
 * history indexed, 90 days of the top holders' transfers ran past the timeout
 * on the busiest assets; 30 is about what the index held before the backfill.
 */
export const HOLDER_LINK_DAYS = 30;

// a few seconds on the busiest assets, and the ranking only changes daily
const cachedHolderLinks = unstable_cache(
  (asset: string, holders: string[]) => indexedHolderLinks(asset, holders, HOLDER_LINK_DAYS),
  ["holder-links", `${HOLDER_LINK_DAYS}d`],
  { revalidate: 3600 },
);

// assets whose links timed out, until when not to ask again. A failed read
// isn't cached, so the busiest assets would run it to the timeout on every visit
const linksFailed = new Map<string, number>();

/** Which of the given holders moved the asset between each other. Indexer only, null when off or failed. */
export async function getHolderLinks(identity: AssetIdentity, holders: string[]): Promise<IndexedHolderLink[] | null> {
  const key = assetKey(identity);
  if ((linksFailed.get(key) ?? 0) > Date.now()) return null;
  const links = await indexerRead("holder links", () => cachedHolderLinks(key, holders));
  if (links === null && (await indexerActive())) linksFailed.set(key, Date.now() + 3_600_000);
  return links;
}

export interface TopToken {
  identity: Extract<AssetIdentity, { kind: "issued" }>;
  org: string;
  image: string | null;
  /** From our pools, else the order book against XLM; XLM from the XLM / USDC pool. */
  priceUsd: number | null;
  /** Distinct senders over the last 7 days. */
  senders: number;
  /** The same, per day, oldest first. */
  dailySenders: number[];
  holders: number;
}

const TOKEN_CANDIDATES = 40;
const TOP_TOKENS = 6;

// throws on indexer errors so unstable_cache keeps only good results
async function loadTopTokens(): Promise<TopToken[]> {
  const listed = (await indexedListedAssets(TOKEN_CANDIDATES)).map((a) => ({
    ...a,
    contractId: new Asset(a.code, a.issuer).contractId(Networks.PUBLIC),
  }));
  const activity = new Map(
    (await indexedTokenActivity(listed.map((a) => a.contractId))).map((a) => [a.contractId, a]),
  );
  // airdropped assets top the holder count, so rank by who actually moves them
  const ranked = listed
    .flatMap((a) => {
      const act = activity.get(a.contractId);
      return act ? [{ ...a, ...act }] : [];
    })
    .sort((a, b) => b.senders - a.senders)
    .slice(0, TOP_TOKENS);

  if (!ranked.length) return [];

  const [tomls, book] = await Promise.all([
    Promise.all(ranked.map((a) => fetchTomlOrgInfo(a.homeDomain))),
    indexedPricePools().then(buildPriceBook),
  ]);
  const prices = await Promise.all(
    ranked.map(async (a) => {
      const key = `${a.code}:${a.issuer}`;
      const pooled = book.assets.get(key);
      if (pooled) return pooled.usd;
      const mid = await indexedXlmPrice(key).catch(() => null);
      return mid === null ? null : orderBookPrice(book, mid).usd;
    }),
  );
  return ranked.map((a, i) => {
    const toml = tomls[i];
    // big issuers don't always serve a toml (circle.com doesn't), the home domain stands in
    return {
      identity: { kind: "issued", code: a.code, issuer: a.issuer },
      org: toml?.orgName ?? a.homeDomain,
      image:
        toml?.currencies.find((c) => c.code === a.code && c.issuer === a.issuer)?.image ?? null,
      priceUsd: prices[i],
      senders: a.senders,
      dailySenders: a.dailySenders,
      holders: a.holders,
    };
  });
}

const cachedTopTokens = unstable_cache(loadTopTokens, ["home-top-tokens"], { revalidate: 900 });

/** Home card, mainnet whatever network is selected. Indexer only, null when it is off or failed. */
export async function getTopTokens(): Promise<TopToken[] | null> {
  return withIndexer("top tokens", cachedTopTokens, async () => null, { anyNetwork: true });
}
