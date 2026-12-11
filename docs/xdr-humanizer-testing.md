# XDR decoder and humanizer unit tests

Run from the repository root:

```sh
bun install --frozen-lockfile
bun run test:unit
bun run test:unit:coverage
```

Coverage is intentionally scoped to `lib/stellar/humanize.ts` and
`lib/stellar/xdrDecode.ts`; the command still runs the entire library unit suite.
The HTML report is generated at `coverage/index.html`, with machine-readable
metrics in `coverage/coverage-summary.json`. Reports are ignored by Git.

`vitest.config.ts` enforces per-file minimums of 95% statements, 95% lines,
90% branches and 100% functions, with a stricter override requiring 100% of all
four metrics for `xdrDecode.ts`. These metrics complement the explicit operation
checklist below; executing a switch branch alone does not establish correctness.

## Operation checklist

`humanize.test.ts` asserts the exact segments (including addresses, asset issuers
and precise amount strings), badges and single-operation transaction labels.
`xdr-operation-results.test.ts` serializes and decodes an operation failure result
for every type. Both suites compare their fixture inventory against the installed
Stellar SDK enum so an SDK operation addition cannot silently go untested.

| Operation                          | Humanizer | XDR failure result |
| ---------------------------------- | --------- | ------------------ |
| `create_account`                   | Yes       | Yes                |
| `payment`                          | Yes       | Yes                |
| `path_payment_strict_receive`      | Yes       | Yes                |
| `manage_sell_offer`                | Yes       | Yes                |
| `create_passive_sell_offer`        | Yes       | Yes                |
| `set_options`                      | Yes       | Yes                |
| `change_trust`                     | Yes       | Yes                |
| `allow_trust`                      | Yes       | Yes                |
| `account_merge`                    | Yes       | Yes                |
| `inflation`                        | Yes       | Yes                |
| `manage_data`                      | Yes       | Yes                |
| `bump_sequence`                    | Yes       | Yes                |
| `manage_buy_offer`                 | Yes       | Yes                |
| `path_payment_strict_send`         | Yes       | Yes                |
| `create_claimable_balance`         | Yes       | Yes                |
| `claim_claimable_balance`          | Yes       | Yes                |
| `begin_sponsoring_future_reserves` | Yes       | Yes                |
| `end_sponsoring_future_reserves`   | Yes       | Yes                |
| `revoke_sponsorship`               | Yes       | Yes                |
| `clawback`                         | Yes       | Yes                |
| `clawback_claimable_balance`       | Yes       | Yes                |
| `set_trust_line_flags`             | Yes       | Yes                |
| `liquidity_pool_deposit`           | Yes       | Yes                |
| `liquidity_pool_withdraw`          | Yes       | Yes                |
| `invoke_host_function`             | Yes       | Yes                |
| `extend_footprint_ttl`             | Yes       | Yes                |
| `restore_footprint`                | Yes       | Yes                |

Passive sell offers use the protocol's `ManageSellOfferResult` union. The legacy
inflation operation remains covered for historical transaction display.

## Additional scenarios

- Humanizer: offer creation/update/cancellation, trustline addition/removal,
  sponsorship targets, native/issued assets, option and trustline flags,
  sender/recipient/observer perspectives, self-payments, missing optional data,
  contract creation/upload/invocation, malformed contract parameters, unknown
  operations and mixed-operation transaction labels.
- XDR values: large signed integers, bytes, addresses, vectors, native maps and
  objects, JSON-safe conversion and corrupt/truncated input.
- Envelopes: invocation indexing, contract creation variants, WASM upload,
  Soroban resources, legacy/v1/fee-bump time bounds, v2 preconditions and unbounded
  endpoints.
- Metadata: v3/v4 return values and events, absent returns, contractless events,
  per-operation events kept separate from transaction fee events, fee charges
  and refunds, and malformed metadata.
- Archives: ledger-close metadata v0/v1/v2, sequential and parallel transaction
  sets, hash-based envelope matching, signatures, wrong-network/missing-hash
  lookups and empty/corrupt archives.
- Token events: transfer/mint/burn/clawback directions, optional admin addresses,
  self-transfers, muxed amount maps, malformed payloads, and network-bound asset
  identity verification.
- Results and memos: successful and failed operations, outer operation errors,
  fee-bump inner results, transaction-level failures, and text/id/hash/return memos.

`xdr-test-fixtures.ts` builds deterministic serialized fixtures using the installed
SDK. Tests do not call Horizon, RPC or an indexer, and do not submit transactions.
Some synthetic envelopes exercise parser indexing rather than network validity.
These are unit tests, not proof of consensus validity or end-to-end rendering.

`xdr-decoder-fallbacks.test.ts` covers the defensive recovery paths. Serialized
XDR maps that JavaScript cannot represent as object keys exercise topic/data
conversion failures. Three isolated fault-injection tests simulate SDK address
conversion failures, buffer conversion failures and a future host-function
variant; mocks are restored after every test. No production code is excluded
from coverage. The decoder reaches 100% lines, statements, branches and functions
in the 399-test suite. This does not claim to test every possible malformed value
or every operation result code.

## Regression fixes

The new tests demonstrated failures before these fixes:

1. Account history for a path-payment sender now uses the source amount and
   asset. For example, exchanging 25 XLM for 10 USDC says the sender sent 25 XLM;
   the recipient still sees 10 USDC received.
2. XDR fee-bump failures retain the inner operation's failure reason, such as
   `payment underfunded`, alongside the outer transaction result.
3. Time bounds are decoded from legacy v0 and fee-bump envelopes as well as v1.

Before this work the full suite had 208 tests. The original XDR tests focused on
three helper functions, and humanizer assertions appeared in indexer tests for
four operation types. The dedicated suites now provide the explicit 27-type
checklist and decoder fixtures above.
