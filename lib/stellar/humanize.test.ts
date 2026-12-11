import { Address, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  humanizeOperation,
  humanizeOperationFor,
  opBadge,
  txTypeLabel,
  type Segment,
} from "./humanize";
import type { OperationRecord } from "./transactions";

const ALICE = "GCIWHQ7DH2LA5BC7VWCJCYJNISJTU3RYTZJCD3P5EU7BRYS7CFDVVVWB";
const BOB = "GBXOBDHNIVA4WOVIGDKBZQ6USVWIDFHEMPUPOARM5D2EHNQAN2IZMIHY";
const ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const CONTRACT = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
const ID = "0123456789abcdef".repeat(4);
const credit = {
  asset_type: "credit_alphanum4",
  asset_code: "USDC",
  asset_issuer: ISSUER,
};
const offer = {
  amount: "10.0000000",
  offer_id: "0",
  price: "2.5",
  selling_asset_type: "native",
  buying_asset_type: "credit_alphanum4",
  buying_asset_code: "USDC",
  buying_asset_issuer: ISSUER,
};
const payment = { from: ALICE, to: BOB, amount: "10.0000000", ...credit };
const pathPayment = {
  ...payment,
  source_amount: "25.0000000",
  source_asset_type: "native",
};
const parameters = [
  { type: "Address", value: new Address(CONTRACT).toScVal().toXDR("base64") },
  { type: "Sym", value: xdr.ScVal.scvSymbol("transfer").toXDR("base64") },
];

// Expected segments also protect the link/amount metadata used by OpSentence.
const text = (value: string): Segment => ({ kind: "text", text: value });
const address = (value: string): Segment => ({
  kind: "address",
  address: value,
});
const code = (value: string): Segment => ({ kind: "code", text: value });
const xlm = (amount: string): Segment => ({
  kind: "amount",
  amount,
  assetCode: "XLM",
});
const usdc = (amount: string): Segment => ({
  kind: "amount",
  amount,
  assetCode: "USDC",
  assetIssuer: ISSUER,
});
const usdcAsset: Segment = {
  kind: "asset",
  assetCode: "USDC",
  assetIssuer: ISSUER,
};
const xlmAsset: Segment = { kind: "asset", assetCode: "XLM" };

function record(
  type: string,
  fields: Record<string, unknown> = {},
): OperationRecord {
  return {
    id: "1",
    paging_token: "1",
    source_account: ALICE,
    type,
    created_at: "2026-01-01T00:00:00Z",
    transaction_hash: "ab".repeat(32),
    transaction_successful: true,
    ...fields,
  } as unknown as OperationRecord;
}

type OperationCase = {
  type: string;
  fields: Record<string, unknown>;
  expected: Segment[];
  badge: string;
  tone?: "contract";
};

// Keep this independent of humanize.ts. The SDK enum assertion below makes a
// newly introduced protocol operation fail until an explicit case is added.
const operationCases: OperationCase[] = [
  {
    type: "create_account",
    fields: { funder: ALICE, account: BOB, starting_balance: "2.0000000" },
    badge: "create",
    expected: [
      address(ALICE),
      text(" created account "),
      address(BOB),
      text(" with "),
      xlm("2.0000000"),
    ],
  },
  {
    type: "payment",
    fields: payment,
    badge: "payment",
    expected: [
      address(ALICE),
      text(" sent "),
      usdc("10.0000000"),
      text(" to "),
      address(BOB),
    ],
  },
  {
    type: "path_payment_strict_receive",
    fields: pathPayment,
    badge: "path payment",
    expected: [
      address(ALICE),
      text(" sent "),
      xlm("25.0000000"),
      text(" → "),
      usdc("10.0000000"),
      text(" to "),
      address(BOB),
      text(" via path payment"),
    ],
  },
  {
    type: "path_payment_strict_send",
    fields: pathPayment,
    badge: "path payment",
    expected: [
      address(ALICE),
      text(" sent "),
      xlm("25.0000000"),
      text(" → "),
      usdc("10.0000000"),
      text(" to "),
      address(BOB),
      text(" via path payment"),
    ],
  },
  {
    type: "manage_sell_offer",
    fields: offer,
    badge: "trade",
    expected: [
      address(ALICE),
      text(" created sell offer: "),
      xlm("10.0000000"),
      text(" for "),
      usdcAsset,
      text(" at "),
      code("2.5"),
    ],
  },
  {
    type: "manage_buy_offer",
    fields: offer,
    badge: "trade",
    expected: [
      address(ALICE),
      text(" created buy offer: "),
      usdc("10.0000000"),
      text(" paying with "),
      xlmAsset,
      text(" at "),
      code("2.5"),
    ],
  },
  {
    type: "create_passive_sell_offer",
    fields: offer,
    badge: "trade",
    expected: [
      address(ALICE),
      text(" created passive sell offer: "),
      xlm("10.0000000"),
      text(" for "),
      usdcAsset,
      text(" at "),
      code("2.5"),
    ],
  },
  {
    type: "set_options",
    fields: { home_domain: "example.org" },
    badge: "options",
    expected: [
      address(ALICE),
      text(" updated account options"),
      text(": "),
      code("home domain → example.org"),
    ],
  },
  {
    type: "change_trust",
    fields: { ...credit, trustor: BOB, limit: "100.0000000" },
    badge: "trustline",
    expected: [address(BOB), text(" added trustline to "), usdcAsset],
  },
  {
    type: "allow_trust",
    fields: { ...credit, trustee: ALICE, trustor: BOB, authorize: true },
    badge: "trustline",
    expected: [
      address(ALICE),
      text(" authorized "),
      address(BOB),
      text(" to hold "),
      usdcAsset,
    ],
  },
  {
    type: "account_merge",
    fields: { account: ALICE, into: BOB },
    badge: "merge",
    expected: [address(ALICE), text(" merged into "), address(BOB)],
  },
  {
    type: "inflation",
    fields: {},
    badge: "inflation",
    expected: [address(ALICE), text(" ran inflation")],
  },
  {
    type: "manage_data",
    fields: { name: "hello", value: "d29ybGQ=" },
    badge: "data",
    expected: [address(ALICE), text(" set data entry "), code("hello")],
  },
  {
    type: "bump_sequence",
    fields: { bump_to: "9007199254740993" },
    badge: "sequence",
    expected: [
      address(ALICE),
      text(" bumped sequence to "),
      code("9007199254740993"),
    ],
  },
  {
    type: "create_claimable_balance",
    fields: {
      asset: `USDC:${ISSUER}`,
      amount: "10.0000000",
      claimants: [{ destination: BOB }],
    },
    badge: "claimable",
    expected: [
      address(ALICE),
      text(" created claimable balance of "),
      usdc("10.0000000"),
      text(" for 1 claimant(s)"),
    ],
  },
  {
    type: "claim_claimable_balance",
    fields: { claimant: BOB, balance_id: ID },
    badge: "claimable",
    expected: [address(BOB), text(" claimed balance "), code("01234567…")],
  },
  {
    type: "begin_sponsoring_future_reserves",
    fields: { sponsored_id: BOB },
    badge: "sponsorship",
    expected: [
      address(ALICE),
      text(" began sponsoring reserves for "),
      address(BOB),
    ],
  },
  {
    type: "end_sponsoring_future_reserves",
    fields: {},
    badge: "sponsorship",
    expected: [address(ALICE), text(" ended reserve sponsorship")],
  },
  {
    type: "revoke_sponsorship",
    fields: { account_id: BOB },
    badge: "sponsorship",
    expected: [
      address(ALICE),
      text(" revoked sponsorship"),
      text(" of "),
      address(BOB),
    ],
  },
  {
    type: "clawback",
    fields: { ...credit, from: BOB, amount: "10.0000000" },
    badge: "clawback",
    expected: [
      address(ALICE),
      text(" clawed back "),
      usdc("10.0000000"),
      text(" from "),
      address(BOB),
    ],
  },
  {
    type: "clawback_claimable_balance",
    fields: { balance_id: ID },
    badge: "claimable",
    expected: [
      address(ALICE),
      text(" clawed back claimable balance "),
      code("01234567…"),
    ],
  },
  {
    type: "set_trust_line_flags",
    fields: {
      ...credit,
      trustor: BOB,
      set_flags_s: ["authorized"],
      clear_flags_s: ["clawback_enabled"],
    },
    badge: "trustline",
    expected: [
      address(ALICE),
      text(" changed trustline flags for "),
      address(BOB),
      text(" on "),
      usdcAsset,
      text(": "),
      code("set authorized · cleared clawback_enabled"),
    ],
  },
  {
    type: "liquidity_pool_deposit",
    fields: { liquidity_pool_id: ID, shares_received: "1.0000000" },
    badge: "pool",
    expected: [
      address(ALICE),
      text(" deposited into liquidity pool "),
      code("01234567…"),
      text(", received "),
      code("1.0000000 shares"),
    ],
  },
  {
    type: "liquidity_pool_withdraw",
    fields: { liquidity_pool_id: ID, shares: "1.0000000" },
    badge: "pool",
    expected: [
      address(ALICE),
      text(" withdrew "),
      code("1.0000000 shares"),
      text(" from liquidity pool "),
      code("01234567…"),
    ],
  },
  {
    type: "invoke_host_function",
    fields: { function: "HostFunctionTypeInvokeContract", parameters },
    badge: "invoke",
    tone: "contract",
    expected: [
      address(ALICE),
      text(" invoked "),
      code("transfer"),
      text(" on "),
      address(CONTRACT),
    ],
  },
  {
    type: "extend_footprint_ttl",
    fields: { extend_to: 1000 },
    badge: "soroban",
    tone: "contract",
    expected: [
      address(ALICE),
      text(" extended contract data TTL to ledger "),
      code("1000"),
    ],
  },
  {
    type: "restore_footprint",
    fields: {},
    badge: "soroban",
    tone: "contract",
    expected: [address(ALICE), text(" restored archived contract data")],
  },
];

describe("operation type coverage", () => {
  it("has exactly one explicit fixture for every SDK operation", () => {
    const sdkTypes = (
      xdr.OperationType as unknown as { values(): Array<{ name: string }> }
    )
      .values()
      .map((type) =>
        type.name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`),
      );
    expect(operationCases.map(({ type }) => type).sort()).toEqual(
      sdkTypes.sort(),
    );
  });

  it.each(operationCases)(
    "$type: sentence and badge",
    ({ type, fields, expected, badge, tone }) => {
      expect(humanizeOperation(record(type, fields))).toEqual(expected);
      expect(opBadge(type)).toEqual({ label: badge, tone: tone ?? "neutral" });
      expect(txTypeLabel([type])).toEqual({
        label: badge,
        tone: tone ?? "neutral",
      });
    },
  );
});

describe("humanizer variants", () => {
  it("keeps native payments and large amounts exact", () => {
    expect(
      humanizeOperation(
        record("payment", {
          ...payment,
          asset_type: "native",
          amount: "9007199254740993.0000001",
        }),
      ),
    ).toEqual([
      address(ALICE),
      text(" sent "),
      xlm("9007199254740993.0000001"),
      text(" to "),
      address(BOB),
    ]);
  });

  it.each(["manage_sell_offer", "manage_buy_offer"])(
    "%s: updates and cancels",
    (type) => {
      const side = type === "manage_sell_offer" ? "sell" : "buy";
      const amount = side === "sell" ? xlm("10.0000000") : usdc("10.0000000");
      expect(
        humanizeOperation(record(type, { ...offer, offer_id: 42 })),
      ).toEqual([
        address(ALICE),
        text(` updated ${side} offer: `),
        amount,
        text(side === "sell" ? " for " : " paying with "),
        side === "sell" ? usdcAsset : xlmAsset,
        text(" at "),
        code("2.5"),
      ]);
      expect(
        humanizeOperation(
          record(type, { ...offer, offer_id: "42", amount: "0.0000000" }),
        ),
      ).toEqual([
        address(ALICE),
        text(` cancelled ${side} offer `),
        code("#42"),
      ]);
    },
  );

  it("describes all account option fields, including zero weights", () => {
    expect(
      humanizeOperation(
        record("set_options", {
          signer_key: BOB,
          signer_weight: 0,
          master_key_weight: 0,
          low_threshold: 0,
          med_threshold: 1,
          high_threshold: 2,
          set_flags_s: ["auth_required"],
          clear_flags_s: ["auth_revocable"],
          inflation_dest: BOB,
        }),
      ),
    ).toEqual([
      address(ALICE),
      text(" updated account options"),
      text(": "),
      code(
        "signer GBXO… weight 0 · master weight → 0 · thresholds 0/1/2 · set flags auth_required · clear flags auth_revocable · inflation destination",
      ),
    ]);
    expect(humanizeOperation(record("set_options"))).toEqual([
      address(ALICE),
      text(" updated account options"),
    ]);
  });

  it("removes an issued-asset trustline", () => {
    expect(
      humanizeOperation(
        record("change_trust", { ...credit, trustor: BOB, limit: "0.0000000" }),
      ),
    ).toEqual([address(BOB), text(" removed trustline to "), usdcAsset]);
  });

  it.each([
    ["100.0000000", "added"],
    ["0.0000000", "removed"],
  ])("pool trustline with limit %s", (limit, verb) => {
    expect(
      humanizeOperation(
        record("change_trust", {
          trustor: BOB,
          asset_type: "liquidity_pool_shares",
          liquidity_pool_id: ID,
          limit,
        }),
      ),
    ).toEqual([
      address(BOB),
      text(` ${verb} trustline to liquidity pool `),
      code("01234567…"),
    ]);
  });

  it("deauthorizes a trustline", () => {
    expect(
      humanizeOperation(
        record("allow_trust", {
          ...credit,
          trustee: ALICE,
          trustor: BOB,
          authorize: false,
        }),
      ),
    ).toEqual([
      address(ALICE),
      text(" deauthorized "),
      address(BOB),
      text(" to hold "),
      usdcAsset,
    ]);
  });

  it("deletes a data entry", () => {
    expect(
      humanizeOperation(record("manage_data", { name: "hello", value: null })),
    ).toEqual([address(ALICE), text(" deleted data entry "), code("hello")]);
  });

  it("describes native claimable balances and missing claimant details", () => {
    expect(
      humanizeOperation(
        record("create_claimable_balance", {
          asset: "native",
          amount: "1.0000000",
        }),
      ),
    ).toEqual([
      address(ALICE),
      text(" created claimable balance of "),
      xlm("1.0000000"),
      text(" for ? claimant(s)"),
    ]);
  });

  it.each([
    ["trustline_account_id", BOB],
    ["offer_id", "42"],
    ["data_account_id", BOB],
    ["claimable_balance_id", ID],
    ["signer_account_id", BOB],
  ])("revokes sponsorship of %s", (field, target) => {
    expect(
      humanizeOperation(record("revoke_sponsorship", { [field]: target })),
    ).toEqual([
      address(ALICE),
      text(" revoked sponsorship"),
      text(" of "),
      target === BOB ? address(BOB) : code(target),
    ]);
  });

  it("handles sponsorship without a target and trust flags without changes", () => {
    expect(humanizeOperation(record("revoke_sponsorship"))).toEqual([
      address(ALICE),
      text(" revoked sponsorship"),
    ]);
    expect(
      humanizeOperation(
        record("set_trust_line_flags", { ...credit, trustor: BOB }),
      ),
    ).toEqual([
      address(ALICE),
      text(" changed trustline flags for "),
      address(BOB),
      text(" on "),
      usdcAsset,
    ]);
  });

  it("does not invent received shares when the indexer only knows the deposit request", () => {
    expect(
      humanizeOperation(
        record("liquidity_pool_deposit", { liquidity_pool_id: ID }),
      ),
    ).toEqual([
      address(ALICE),
      text(" deposited into liquidity pool "),
      code("01234567…"),
    ]);
  });

  it.each([
    ["HostFunctionTypeCreateContract", " created a contract"],
    ["HostFunctionTypeCreateContractV2", " created a contract"],
    ["HostFunctionTypeUploadContractWasm", " uploaded contract code"],
    ["UploadWasm", " uploaded contract code"],
    ["unknown", " invoked a host function"],
  ])("host function %s", (fn, sentence) => {
    expect(
      humanizeOperation(record("invoke_host_function", { function: fn })),
    ).toEqual([address(ALICE), text(sentence)]);
  });

  it.each([
    undefined,
    [],
    [{ type: "Bytes", value: "AAAA" }],
    [
      { type: "Address", value: "broken" },
      { type: "Sym", value: "broken" },
    ],
  ])(
    "falls back when invocation parameters cannot be decoded: %j",
    (params) => {
      expect(
        humanizeOperation(
          record("invoke_host_function", {
            function: "InvokeContract",
            parameters: params,
          }),
        ),
      ).toEqual([address(ALICE), text(" invoked a contract function")]);
    },
  );

  it("keeps unknown operation types readable", () => {
    expect(humanizeOperation(record("future_operation"))).toEqual([
      address(ALICE),
      text(" performed "),
      code("future operation"),
    ]);
    expect(opBadge("future_operation")).toEqual({
      label: "future operation",
      tone: "neutral",
    });
  });
});

describe("account-specific descriptions", () => {
  it.each([
    "payment",
    "path_payment_strict_receive",
    "path_payment_strict_send",
  ])("%s: sender, recipient and observer", (type) => {
    const op = record(type, pathPayment);
    expect(humanizeOperationFor(op, BOB)).toEqual([
      text("received "),
      usdc("10.0000000"),
      text(" from "),
      address(ALICE),
    ]);
    expect(humanizeOperationFor(op, ALICE)).toEqual([
      text("sent "),
      type === "payment" ? usdc("10.0000000") : xlm("25.0000000"),
      text(" to "),
      address(BOB),
    ]);
    expect(humanizeOperationFor(op, ISSUER)).toEqual(humanizeOperation(op));
  });

  it("does not describe a self-payment as received from somebody else", () => {
    expect(
      humanizeOperationFor(record("payment", { ...payment, to: ALICE }), ALICE),
    ).toEqual([
      text("sent "),
      usdc("10.0000000"),
      text(" to "),
      address(ALICE),
    ]);
  });

  it("describes account creation for the funder, new account and observer", () => {
    const op = record("create_account", {
      funder: ALICE,
      account: BOB,
      starting_balance: "2.0000000",
    });
    expect(humanizeOperationFor(op, BOB)).toEqual([
      text("created with "),
      xlm("2.0000000"),
      text(" by "),
      address(ALICE),
    ]);
    expect(humanizeOperationFor(op, ALICE)).toEqual([
      text("created account "),
      address(BOB),
      text(" with "),
      xlm("2.0000000"),
    ]);
    expect(humanizeOperationFor(op, ISSUER)).toEqual(humanizeOperation(op));
  });

  it("describes a merge from both accounts and leaves the input unchanged", () => {
    const op = record("account_merge", { account: ALICE, into: BOB });
    const before = structuredClone(op);
    expect(humanizeOperationFor(op, BOB)).toEqual([
      text("absorbed "),
      address(ALICE),
    ]);
    expect(humanizeOperationFor(op, ALICE)).toEqual([
      text("merged into "),
      address(BOB),
    ]);
    expect(op).toEqual(before);
  });

  it("removes the repeated source account from generic descriptions", () => {
    expect(humanizeOperationFor(record("restore_footprint"), ALICE)).toEqual([
      text("restored archived contract data"),
    ]);
  });
});

describe("transaction labels", () => {
  it.each([
    { types: [], expected: null },
    {
      types: ["invoke_host_function", "restore_footprint"],
      expected: { label: "2 contract calls", tone: "contract" },
    },
    {
      types: ["payment", "path_payment_strict_send"],
      expected: { label: "multi send", tone: "neutral" },
    },
    {
      types: ["payment", "manage_data"],
      expected: { label: "2 operations", tone: "neutral" },
    },
  ])("$types", ({ types, expected }) => {
    expect(txTypeLabel(types)).toEqual(expected);
  });
});
