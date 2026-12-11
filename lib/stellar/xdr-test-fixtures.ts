import {
  Account,
  Address,
  Asset,
  Keypair,
  Networks,
  Operation,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";

// Deterministic, synthetic fixtures. No network calls, real accounts or funds.
export const ALICE = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1));
export const BOB = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2)).publicKey();
export const CONTRACT = Address.contract(Buffer.alloc(32, 3)).toString();
export const NETWORK = Networks.TESTNET;
export const ZERO_HASH = Buffer.alloc(32);

export function paymentOperation() {
  return Operation.payment({
    destination: BOB,
    asset: Asset.native(),
    amount: "1",
  });
}

export function invocationOperation() {
  return Operation.invokeContractFunction({
    contract: CONTRACT,
    function: "transfer",
    args: [
      new Address(BOB).toScVal(),
      nativeToScVal(9007199254740993n, { type: "i128" }),
    ],
  });
}

export function transaction(operations = [paymentOperation()]) {
  const builder = new TransactionBuilder(new Account(ALICE.publicKey(), "42"), {
    fee: "100",
    networkPassphrase: NETWORK,
    timebounds: { minTime: 123, maxTime: 456 },
  });
  for (const operation of operations) builder.addOperation(operation);
  return builder.build();
}

export function wrapEnvelope(
  envelope: xdr.TransactionEnvelope,
  kind: "v1" | "v0" | "fee-bump",
) {
  if (kind === "v1") return envelope;
  if (kind === "fee-bump") {
    const inner = TransactionBuilder.fromXDR(envelope, NETWORK);
    if (!(inner instanceof Transaction))
      throw new Error("Expected a regular inner transaction");
    return TransactionBuilder.buildFeeBumpTransaction(
      ALICE.publicKey(),
      "200",
      inner,
      NETWORK,
    ).toEnvelope();
  }
  const tx = envelope.v1().tx();
  return xdr.TransactionEnvelope.envelopeTypeTxV0(
    new xdr.TransactionV0Envelope({
      tx: new xdr.TransactionV0({
        sourceAccountEd25519: ALICE.rawPublicKey(),
        fee: tx.fee(),
        seqNum: tx.seqNum(),
        timeBounds: tx.cond().timeBounds(),
        memo: tx.memo(),
        operations: tx.operations(),
        ext: new xdr.TransactionV0Ext(0),
      }),
      signatures: [],
    }),
  );
}

export function contractEvent(
  topics: xdr.ScVal[] = [
    xdr.ScVal.scvSymbol("transfer"),
    new Address(ALICE.publicKey()).toScVal(),
    new Address(BOB).toScVal(),
  ],
  data: xdr.ScVal = nativeToScVal(123n, { type: "i128" }),
  contractId: Buffer | null = Buffer.alloc(32, 3),
) {
  return new xdr.ContractEvent({
    ext: new xdr.ExtensionPoint(0),
    // The SDK declaration incorrectly models optional opaque bytes as an array.
    contractId: contractId as unknown as ConstructorParameters<
      typeof xdr.ContractEvent
    >[0]["contractId"],
    type: xdr.ContractEventType.contract(),
    body: new xdr.ContractEventBody(
      0,
      new xdr.ContractEventV0({ topics, data }),
    ),
  });
}

export function transactionEvent(amount: bigint, topic = "fee") {
  return new xdr.TransactionEvent({
    stage:
      amount < 0n
        ? xdr.TransactionEventStage.transactionEventStageAfterTx()
        : xdr.TransactionEventStage.transactionEventStageBeforeAllTxes(),
    event: contractEvent(
      [xdr.ScVal.scvSymbol(topic)],
      nativeToScVal(amount, { type: "i128" }),
    ),
  });
}

export function metadata(
  version: 3 | 4,
  options: {
    returnValue?: xdr.ScVal;
    events?: xdr.ContractEvent[];
    feeEvents?: xdr.TransactionEvent[];
    noSoroban?: boolean;
  } = {},
) {
  const {
    returnValue = xdr.ScVal.scvU32(42),
    events = [],
    feeEvents = [],
    noSoroban = false,
  } = options;
  const common = {
    ext: new xdr.ExtensionPoint(0),
    txChangesBefore: [],
    txChangesAfter: [],
  };
  if (version === 3) {
    return new xdr.TransactionMeta(
      3,
      new xdr.TransactionMetaV3({
        ...common,
        operations: [],
        sorobanMeta: noSoroban
          ? null
          : new xdr.SorobanTransactionMeta({
              ext: new xdr.SorobanTransactionMetaExt(0),
              events,
              returnValue,
              diagnosticEvents: [],
            }),
      }),
    );
  }
  return new xdr.TransactionMeta(
    4,
    new xdr.TransactionMetaV4({
      ...common,
      operations: events.map(
        (event) =>
          new xdr.OperationMetaV2({
            ext: new xdr.ExtensionPoint(0),
            changes: [],
            events: [event],
          }),
      ),
      sorobanMeta: noSoroban
        ? null
        : new xdr.SorobanTransactionMetaV2({
            ext: new xdr.SorobanTransactionMetaExt(0),
            returnValue,
          }),
      events: feeEvents,
      diagnosticEvents: [],
    }),
  );
}

export function transactionResult(
  result = xdr.TransactionResultResult.txSuccess([]),
) {
  return new xdr.TransactionResult({
    feeCharged: xdr.Int64.fromString("100"),
    result,
    ext: new xdr.TransactionResultExt(0),
  });
}

function ledgerHeader() {
  return new xdr.LedgerHeaderHistoryEntry({
    hash: ZERO_HASH,
    ext: new xdr.LedgerHeaderHistoryEntryExt(0),
    header: new xdr.LedgerHeader({
      ledgerVersion: 23,
      previousLedgerHash: ZERO_HASH,
      scpValue: new xdr.StellarValue({
        txSetHash: ZERO_HASH,
        closeTime: xdr.Uint64.fromString("123"),
        upgrades: [],
        ext: xdr.StellarValueExt.stellarValueBasic(),
      }),
      txSetResultHash: ZERO_HASH,
      bucketListHash: ZERO_HASH,
      ledgerSeq: 1,
      totalCoins: xdr.Int64.fromString("0"),
      feePool: xdr.Int64.fromString("0"),
      inflationSeq: 0,
      idPool: xdr.Uint64.fromString("0"),
      baseFee: 100,
      baseReserve: 5000000,
      maxTxSetSize: 100,
      skipList: [ZERO_HASH, ZERO_HASH, ZERO_HASH, ZERO_HASH],
      ext: new xdr.LedgerHeaderExt(0),
    }),
  });
}

export function ledgerBatch(
  version: 0 | 1 | 2,
  options: {
    envelopes?: xdr.TransactionEnvelope[];
    appliedHash?: Buffer;
    parallel?: boolean;
  } = {},
) {
  const tx = transaction();
  tx.sign(ALICE);
  // The target comes second, so matching must be by hash, not array position.
  const other = transaction([
    Operation.manageData({ name: "other", value: "value" }),
  ]);
  const {
    envelopes = [other.toEnvelope(), tx.toEnvelope()],
    appliedHash = tx.hash(),
    parallel = false,
  } = options;
  const meta = metadata(4);
  const result = transactionResult();
  const applied = {
    result: new xdr.TransactionResultPair({
      transactionHash: appliedHash,
      result,
    }),
    feeProcessing: [],
    txApplyProcessing: meta,
  };
  const common = {
    ledgerHeader: ledgerHeader(),
    upgradesProcessing: [],
    scpInfo: [],
  };
  let close: xdr.LedgerCloseMeta;
  if (version === 0) {
    close = new xdr.LedgerCloseMeta(
      0,
      new xdr.LedgerCloseMetaV0({
        ...common,
        txSet: new xdr.TransactionSet({
          previousLedgerHash: ZERO_HASH,
          txes: envelopes,
        }),
        txProcessing: [new xdr.TransactionResultMeta(applied)],
      }),
    );
  } else {
    const phase = parallel
      ? new xdr.TransactionPhase(
          1,
          new xdr.ParallelTxsComponent({
            baseFee: null,
            executionStages: [[envelopes]],
          }),
        )
      : new xdr.TransactionPhase(0, [
          xdr.TxSetComponent.txsetCompTxsMaybeDiscountedFee(
            new xdr.TxSetComponentTxsMaybeDiscountedFee({
              baseFee: null,
              txes: envelopes,
            }),
          ),
        ]);
    const body = {
      ...common,
      ext: new xdr.LedgerCloseMetaExt(0),
      txSet: new xdr.GeneralizedTransactionSet(
        1,
        new xdr.TransactionSetV1({
          previousLedgerHash: ZERO_HASH,
          phases: [phase],
        }),
      ),
      totalByteSizeOfLiveSorobanState: xdr.Uint64.fromString("0"),
      evictedKeys: [],
    };
    close =
      version === 1
        ? new xdr.LedgerCloseMeta(
            1,
            new xdr.LedgerCloseMetaV1({
              ...body,
              txProcessing: [new xdr.TransactionResultMeta(applied)],
              unused: [],
            }),
          )
        : new xdr.LedgerCloseMeta(
            2,
            new xdr.LedgerCloseMetaV2({
              ...body,
              txProcessing: [
                new xdr.TransactionResultMetaV1({
                  ...applied,
                  ext: new xdr.ExtensionPoint(0),
                  postTxApplyFeeProcessing: [],
                }),
              ],
            }),
          );
  }
  return {
    batch: new xdr.LedgerCloseMetaBatch({
      startSequence: 1,
      endSequence: 1,
      ledgerCloseMeta: [close],
    }).toXDR(),
    hash: tx.hash().toString("hex"),
    expected: {
      envelope: tx.toXDR(),
      result: result.toXDR("base64"),
      meta: meta.toXDR("base64"),
      signatures: tx.signatures.map((signature) =>
        signature.signature().toString("base64"),
      ),
    },
  };
}
