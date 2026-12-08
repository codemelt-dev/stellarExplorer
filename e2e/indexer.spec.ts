import { test, expect } from "./support/test";
import {
  CLASSIC_POOL_ADDRESS,
  INDEXED_ACCOUNT,
  INDEXED_LEDGER,
  INDEXED_LEDGER_HASH,
  INDEXED_SEARCH_CODE,
  INDEXED_TX_HASH,
  INDEXER_UNAVAILABLE_LEDGER,
  MISSING_INDEXED_ASSET_CODE,
  SOROSWAP_PAIR,
} from "./fixtures/indexer";
import {
  ISSUER,
  RECIPIENT,
  ledgerRecord,
  transactions,
  TX,
} from "./fixtures/stellar";

test.beforeEach(async ({ context, baseURL }) => {
  if (!baseURL) throw new Error("Playwright baseURL is required");
  await context.addCookies([
    {
      name: "network",
      value: "mainnet",
      url: baseURL,
    },
  ]);
});

test("a ClickHouse outage falls back to Horizon for a known mainnet ledger", async ({
  page,
}) => {
  await page.goto(`/ledger/${INDEXER_UNAVAILABLE_LEDGER}`);
  const main = page.getByRole("main");

  await expect(
    page.getByRole("heading", {
      name: `Ledger ${INDEXER_UNAVAILABLE_LEDGER.toLocaleString("en-US")}`,
    }),
  ).toBeVisible();
  await expect(main.locator(`[title="${ledgerRecord().hash}"]`)).toBeVisible();
  await expect(main.locator(`[title="${INDEXED_LEDGER_HASH}"]`)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "3 transactions" }),
  ).toBeVisible();
  await expect(
    main.locator(`[title="${transactions[TX.payment].hash}"]`),
  ).toBeVisible();
});

test("mainnet ledger history and detail come from authenticated ClickHouse requests", async ({
  page,
}) => {
  await page.goto("/ledgers");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { name: "Ledgers" })).toBeVisible();
  await expect(main.getByText("Latest on mainnet")).toBeVisible();
  const row = main.getByRole("link", {
    name: `Open ledger ${INDEXED_LEDGER}`,
    exact: true,
  });
  await expect(row).toContainText(INDEXED_LEDGER.toLocaleString("en-US"));
  await expect(row).toContainText("66.7%");
  await expect(row.locator(`[title="${INDEXED_LEDGER_HASH}"]`)).toBeVisible();

  await row
    .getByRole("link", { name: INDEXED_LEDGER.toLocaleString("en-US") })
    .click();
  await expect(
    page.getByRole("heading", {
      name: `Ledger ${INDEXED_LEDGER.toLocaleString("en-US")}`,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "1 transaction" }),
  ).toBeVisible();
  await expect(main.locator(`[title="${INDEXED_TX_HASH}"]`)).toBeVisible();
});

test("mainnet XLM summary and holder ranking use indexer data", async ({
  page,
}) => {
  await page.goto("/asset/XLM");
  const main = page.getByRole("main");

  await expect(main.getByRole("heading", { name: "XLM" })).toBeVisible();
  await expect(main.getByText("7,654,321", { exact: true })).toBeVisible();
  await expect(main.getByText("50.0M", { exact: true })).toBeVisible();
  await expect(main.getByText("40.0%", { exact: true })).toBeVisible();
  await expect(
    main.getByRole("heading", { name: "Top holders" }),
  ).toBeVisible();
  await expect(main.getByText("12,500,000 XLM", { exact: true })).toBeVisible();
  await expect(main.getByText("$0.200", { exact: true })).toBeVisible();
  await expect(
    main.getByText("from the XLM / USDC pool of 10.0M XLM", { exact: true }),
  ).toBeVisible();

  await expect(main.getByRole("heading", { name: "Holder map" })).toBeVisible();
  await expect(
    main.getByRole("img", {
      name: "Top 2 holders of XLM as bubbles sized by their share of the supply",
    }),
  ).toBeVisible();
  await expect(
    main.getByText(
      /Lines join holders that moved XLM between each other in the last 30 days/,
    ),
  ).toBeVisible();
  await expect(
    main.getByText(/1 cluster holds 40\.00% of the supply/),
  ).toBeVisible();
});

test("liquidity pools rank classic and Soroswap pools by value from the indexer", async ({
  page,
}) => {
  await page.goto("/liquidity-pools");
  const main = page.getByRole("main");
  const rows = main.getByRole("link", { name: "Open pool" });

  await expect(
    main.getByRole("heading", { name: "Liquidity pools" }),
  ).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("$4.0M");
  await expect(rows.nth(0)).toContainText("$200");
  await expect(rows.nth(0)).toContainText("Stellar AMM");
  await expect(rows.nth(1)).toContainText("$400.0K");
  await expect(rows.nth(1)).toContainText("Soroswap");

  await main
    .getByRole("navigation", { name: "Pool protocol" })
    .getByRole("link", { name: "Soroswap" })
    .click();
  await expect(page).toHaveURL(/\?type=soroswap$/);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("$400.0K");
  await expect(main.getByText(/1 of the top 2 by value\./)).toBeVisible();
});

test("a Soroswap pool page reads its reserves from the pair's events", async ({
  page,
}) => {
  await page.goto(`/pool/${SOROSWAP_PAIR}`);
  const main = page.getByRole("main");

  await expect(
    main.getByText("Soroswap, constant product, 0.30% fee", { exact: true }),
  ).toBeVisible();
  await expect(main.getByText("$400.0K", { exact: true })).toBeVisible();
  await expect(
    main.getByText("valued by its XLM side", { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByText("constant product pool", { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByText("No trades through this pool in the last 30 days."),
  ).toBeVisible();
});

test("a classic pool page opens from its L address", async ({ page }) => {
  await page.goto(`/pool/${CLASSIC_POOL_ADDRESS}`);
  const main = page.getByRole("main");

  await expect(
    main.getByText("constant product, 0.30% fee", { exact: true }),
  ).toBeVisible();
  await expect(main.getByText("$4.0M", { exact: true })).toBeVisible();
  await expect(main.getByText("$200", { exact: true })).toBeVisible();
  await expect(main.getByText("3 trades", { exact: true })).toBeVisible();
  await expect(main.getByText("832", { exact: true })).toBeVisible();
  await expect(
    main.getByText("400.0K pool shares", { exact: true }),
  ).toBeVisible();

  // nothing moved since yesterday, so both days hold today's reserves
  await main
    .getByRole("group", { name: "Metric" })
    .getByRole("button", { name: "TVL" })
    .click();
  await expect(
    main.getByRole("img", {
      name: "XLM / USDC pool value locked over the last 2 days, currently $4.0M",
    }),
  ).toBeVisible();
});

test("the DeFi overview adds up our pools by protocol next to DefiLlama", async ({
  page,
}) => {
  await page.goto("/defi");
  const main = page.getByRole("main");

  await expect(
    main.getByRole("heading", { name: "DeFi on Stellar" }),
  ).toBeVisible();
  await expect(main.getByText("$4.4M", { exact: true })).toBeVisible();
  await expect(main.getByText("2 pools", { exact: true })).toBeVisible();
  await expect(main.getByText("3 trades", { exact: true })).toBeVisible();
  await expect(
    main.getByRole("img", {
      name: "Value locked in the pools we index over the last 2 days, currently $4.4M",
    }),
  ).toBeVisible();

  const classic = main.getByRole("link", {
    name: "Open Stellar AMM",
    exact: true,
  });
  await expect(classic).toContainText("$4.0M");
  await expect(classic).toContainText("not listed");
  // the volume column is yesterday's, and the index has no daily trades here
  await expect(classic).toContainText("$0");
  await expect(
    main.getByRole("link", { name: "Open Soroswap", exact: true }),
  ).toContainText("$400.0K");
  await expect(
    main.getByRole("link", { name: "Open Blend", exact: true }),
  ).toContainText("not indexed yet");
  await expect(
    main.getByText(/Couldn't reach DefiLlama, so its columns are empty/),
  ).toBeVisible();
});

test("analytics charts the network's complete days from the indexer", async ({
  page,
}) => {
  await page.goto("/analytics");
  const main = page.getByRole("main");

  await expect(
    main.getByRole("heading", { name: "Analytics", exact: true }),
  ).toBeVisible();
  // the latest day was a fifth busier on every count than the one before
  await expect(
    main.getByText("+20.0% vs 7-day average", { exact: true }),
  ).toHaveCount(6);
  await expect(
    main.getByRole("img", {
      name: "Transactions per day over the last 2 days, latest 6.0M",
    }),
  ).toBeVisible();
  await expect(
    main.getByRole("img", {
      name: "Fees per day over the last 2 days, latest 4.8K XLM",
    }),
  ).toBeVisible();
  await expect(
    main.getByText("Manage sell offer", { exact: true }),
  ).toBeVisible();
  await expect(main.getByText("46.0%", { exact: true })).toBeVisible();

  const top = main.getByRole("region", { name: "Most called contracts" });
  await expect(top.getByText("1.2K", { exact: true })).toBeVisible();
  await expect(top.getByText("34", { exact: true })).toBeVisible();

  await main.getByText("Daily numbers", { exact: true }).click();
  await expect(
    main.getByRole("cell", { name: "6,000,000", exact: true }),
  ).toBeVisible();
});

test("an unindexed mainnet asset falls back to Horizon's missing-record result", async ({
  page,
}) => {
  await page.goto(`/asset/${MISSING_INDEXED_ASSET_CODE}-${ISSUER}`);

  await expect(
    page
      .getByRole("main")
      .getByText(
        `No asset ${MISSING_INDEXED_ASSET_CODE} from this issuer on mainnet.`,
      ),
  ).toBeVisible();
});

test("mainnet asset code search lists the index's assets, most held first", async ({
  page,
}) => {
  await page.goto(`/search?q=${INDEXED_SEARCH_CODE}`);
  const main = page.getByRole("main");

  await expect(
    main.getByRole("heading", {
      name: `Assets matching ${INDEXED_SEARCH_CODE}`,
    }),
  ).toBeVisible();
  const results = main.locator(`a[href^="/asset/${INDEXED_SEARCH_CODE}-"]`);
  await expect(results).toHaveCount(2);
  await expect(results.first()).toHaveAttribute(
    "href",
    `/asset/${INDEXED_SEARCH_CODE}-${ISSUER}`,
  );
  await expect(
    main.getByText("1,500 trustlines", { exact: true }),
  ).toBeVisible();
  await expect(main.getByText("300 trustlines", { exact: true })).toBeVisible();

  await page.goto(`/search?q=${INDEXED_SEARCH_CODE}-${ISSUER}`);
  await expect(results).toHaveCount(1);
  await expect(
    main.getByText("1,500 trustlines", { exact: true }),
  ).toBeVisible();
  await expect(main.locator(`a[href="/account/${RECIPIENT}"]`)).toHaveCount(0);
});

test("mainnet account history ends where the index ends", async ({ page }) => {
  await page.goto(`/account/${INDEXED_ACCOUNT}`);
  const main = page.getByRole("main");

  await expect(
    main.getByRole("heading", { name: "Account", exact: true }),
  ).toBeVisible();
  await expect(main.getByText("bumped sequence to").first()).toBeVisible();
  await expect(main.getByText("101", { exact: true }).first()).toBeVisible();
  await expect(
    main.getByRole("link", { name: "Older →", exact: true }),
  ).toHaveCount(0);
});

test("a first visit with no network cookie opens on mainnet", async ({
  page,
}) => {
  await page.context().clearCookies();
  await page.goto("/asset/XLM");

  await expect(
    page.getByRole("main").getByText("7,654,321", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Network: Stellar Mainnet/ }),
  ).toBeVisible();
});

test("the indexer stays gated off until the browser switches to mainnet", async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error("Playwright baseURL is required");
  await page
    .context()
    .addCookies([{ name: "network", value: "testnet", url: baseURL }]);
  await page.goto("/asset/XLM");
  const main = page.getByRole("main");

  await expect(
    main.getByText("Switch to Mainnet in the top bar to see them."),
  ).toBeVisible();
  await page.getByRole("button", { name: /Network: Stellar Testnet/ }).click();
  await page.getByRole("menuitem", { name: "Stellar Mainnet" }).click();

  await expect(main.getByRole("heading", { name: "XLM" })).toBeVisible();
  await expect(main.getByText("7,654,321", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Network: Stellar Mainnet/ }),
  ).toBeVisible();
});
