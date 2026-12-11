import { Address, Operation, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  decodeScValBase64,
  decodeTxError,
  getFeeEvents,
  getSorobanEvents,
  getSorobanReturnValue,
  memoDisplay,
  parsePreconditions,
  parseSorobanInvocation,
  parseSorobanResources,
  toDecodedValue,
  transactionMetaFromLedger,
  transactionRawFromLedger,
} from "./xdrDecode";
import {
  ALICE,
  BOB,
  CONTRACT,
  NETWORK,
  ZERO_HASH,
  contractEvent,
  invocationOperation,
  ledgerBatch,
  metadata,
  paymentOperation,
  transaction,
  transactionEvent,
  transactionResult,
  wrapEnvelope,
} from "./xdr-test-fixtures";

const scalar = (text: string, hint?: "number" | "string" | "address") => ({
  kind: "scalar",
  text,
  ...(hint ? { hint } : {}),
});

describe("decoded values", () => {
  it.each([
    { input: null, expected: scalar("void") },
    { input: undefined, expected: scalar("void") },
    {
      input: 9007199254740993n,
      expected: scalar("9007199254740993", "number"),
    },
    { input: -42, expected: scalar("-42", "number") },
    { input: true, expected: scalar("true") },
    { input: "hello", expected: scalar("hello", "string") },
    { input: BOB, expected: scalar(BOB, "address") },
    { input: CONTRACT, expected: scalar(CONTRACT, "address") },
    { input: new Uint8Array([0, 255]), expected: scalar("0x00ff") },
    {
      input: Symbol("unknown"),
      expected: { kind: "raw", text: "Symbol(unknown)" },
    },
  ])("renders $input without losing precision", ({ input, expected }) => {
    expect(toDecodedValue(input)).toEqual(expected);
  });

  it("recursively renders lists, native maps and objects into JSON-safe data", () => {
    const result = toDecodedValue([
      new Map([["amount", 9007199254740993n]]),
      { enabled: false },
    ]);
    expect(result).toEqual({
      kind: "list",
      items: [
        {
          kind: "map",
          entries: [
            { key: "amount", value: scalar("9007199254740993", "number") },
          ],
        },
        { kind: "map", entries: [{ key: "enabled", value: scalar("false") }] },
      ],
    });
    expect(() => JSON.stringify(result)).not.toThrow();
  });

  it.each([
    {
      name: "i128",
      value: nativeToScVal(-9007199254740993n, { type: "i128" }),
      expected: scalar("-9007199254740993", "number"),
    },
    {
      name: "bytes",
      value: xdr.ScVal.scvBytes(Buffer.from([0, 255])),
      expected: scalar("0x00ff"),
    },
    {
      name: "address",
      value: new Address(BOB).toScVal(),
      expected: scalar(BOB, "address"),
    },
    { name: "void", value: xdr.ScVal.scvVoid(), expected: scalar("void") },
    {
      name: "vector",
      value: xdr.ScVal.scvVec([xdr.ScVal.scvU32(7), xdr.ScVal.scvSymbol("ok")]),
      expected: {
        kind: "list",
        items: [scalar("7", "number"), scalar("ok", "string")],
      },
    },
  ])("decodes serialized $name", ({ value, expected }) => {
    expect(decodeScValBase64(value.toXDR("base64"))).toEqual(expected);
  });

  it.each(["", "not-xdr", "AAAA"])(
    'rejects malformed or truncated XDR "%s"',
    (input) => {
      expect(decodeScValBase64(input)).toBeNull();
    },
  );
});

describe("Soroban invocations", () => {
  it.each(["v1", "fee-bump"] as const)(
    "decodes the selected invocation in a %s envelope",
    (kind) => {
      const envelope = wrapEnvelope(
        transaction([invocationOperation()]).toEnvelope(),
        kind,
      );
      expect(parseSorobanInvocation(envelope.toXDR("base64"), 0)).toEqual({
        kind: "invokeContract",
        contractId: CONTRACT,
        functionName: "transfer",
        args: [scalar(BOB, "address"), scalar("9007199254740993", "number")],
      });
    },
  );

  it("selects by operation index rather than always reading the first operation", () => {
    // Synthetic envelope: validates parser indexing, not network admissibility.
    const envelope = transaction([
      paymentOperation(),
      invocationOperation(),
    ]).toXDR();
    expect(parseSorobanInvocation(envelope, 0)).toBeNull();
    expect(parseSorobanInvocation(envelope, 1)?.functionName).toBe("transfer");
    expect(parseSorobanInvocation(envelope, 2)).toBeNull();
    expect(parseSorobanInvocation(envelope, -1)).toBeNull();
  });

  it("does not mistake a legacy payment envelope for an invocation", () => {
    expect(
      parseSorobanInvocation(
        wrapEnvelope(transaction().toEnvelope(), "v0").toXDR("base64"),
        0,
      ),
    ).toBeNull();
  });

  it("recognizes WASM upload", () => {
    const op = Operation.invokeHostFunction({
      func: xdr.HostFunction.hostFunctionTypeUploadContractWasm(
        Buffer.from([0, 97, 115, 109]),
      ),
      auth: [],
    });
    expect(parseSorobanInvocation(transaction([op]).toXDR(), 0)).toEqual({
      kind: "uploadWasm",
      args: [],
    });
  });

  it.each([1, 2])("recognizes contract creation variant %s", (version) => {
    const fields = {
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: new Address(ALICE.publicKey()).toScAddress(),
          salt: ZERO_HASH,
        }),
      ),
      executable: xdr.ContractExecutable.contractExecutableWasm(ZERO_HASH),
    };
    const func =
      version === 1
        ? xdr.HostFunction.hostFunctionTypeCreateContract(
            new xdr.CreateContractArgs(fields),
          )
        : xdr.HostFunction.hostFunctionTypeCreateContractV2(
            new xdr.CreateContractArgsV2({ ...fields, constructorArgs: [] }),
          );
    const op = Operation.invokeHostFunction({ func, auth: [] });
    expect(parseSorobanInvocation(transaction([op]).toXDR(), 0)).toEqual({
      kind: "createContract",
      args: [],
    });
  });

  it("returns null for malformed envelope data", () => {
    expect(parseSorobanInvocation("not-xdr", 0)).toBeNull();
  });
});

describe("Soroban metadata", () => {
  it.each([3, 4] as const)(
    "reads metadata v%s return values and contract events",
    (version) => {
      const input = metadata(version, {
        events: [contractEvent()],
        feeEvents: [transactionEvent(100n)],
      }).toXDR("base64");
      expect(getSorobanReturnValue(input)).toEqual(scalar("42", "number"));
      expect(getSorobanEvents(input)).toEqual([
        {
          contractId: CONTRACT,
          topics: [
            scalar("transfer", "string"),
            scalar(ALICE.publicKey(), "address"),
            scalar(BOB, "address"),
          ],
          data: scalar("123", "number"),
        },
      ]);
    },
  );

  it.each([3, 4] as const)(
    "handles missing Soroban metadata and void returns in v%s",
    (version) => {
      expect(
        getSorobanReturnValue(
          metadata(version, { noSoroban: true }).toXDR("base64"),
        ),
      ).toBeNull();
      expect(
        getSorobanEvents(
          metadata(version, { noSoroban: true }).toXDR("base64"),
        ),
      ).toEqual([]);
      expect(
        getSorobanReturnValue(
          metadata(version, { returnValue: xdr.ScVal.scvVoid() }).toXDR(
            "base64",
          ),
        ),
      ).toBeNull();
    },
  );

  it("handles an absent v4 return value", () => {
    const meta = metadata(4);
    meta.v4().sorobanMeta(
      new xdr.SorobanTransactionMetaV2({
        ext: new xdr.SorobanTransactionMetaExt(0),
        returnValue: null,
      }),
    );
    expect(getSorobanReturnValue(meta.toXDR("base64"))).toBeNull();
  });

  it("preserves events without a contract id and empty optional vectors", () => {
    const empty = xdr.ScVal.scvVec(null);
    const event = contractEvent([empty], empty, null);
    expect(
      getSorobanEvents(metadata(4, { events: [event] }).toXDR("base64")),
    ).toEqual([
      {
        contractId: null,
        topics: [{ kind: "list", items: [] }],
        data: { kind: "list", items: [] },
      },
    ]);
  });

  it.each([
    undefined,
    "",
    "bad-xdr",
    new xdr.TransactionMeta(0, []).toXDR("base64"),
  ])("handles absent, invalid or pre-Soroban metadata: %s", (input) => {
    expect(getSorobanReturnValue(input)).toBeNull();
    expect(getSorobanEvents(input)).toEqual([]);
    expect(getFeeEvents(input)).toBeNull();
  });

  it("adds charges and refunds separately without losing integer precision", () => {
    const input = metadata(4, {
      feeEvents: [
        transactionEvent(9007199254740993n),
        transactionEvent(7n),
        transactionEvent(-20n),
        transactionEvent(-3n),
        transactionEvent(500n, "other"),
      ],
    }).toXDR("base64");
    expect(getFeeEvents(input)).toEqual({
      charged: "9007199254741000",
      refunded: "23",
    });
  });

  it("distinguishes no fee events from a recorded zero fee", () => {
    expect(getFeeEvents(metadata(3).toXDR("base64"))).toBeNull();
    expect(getFeeEvents(metadata(4).toXDR("base64"))).toBeNull();
    expect(
      getFeeEvents(
        metadata(4, { feeEvents: [transactionEvent(0n)] }).toXDR("base64"),
      ),
    ).toEqual({ charged: "0", refunded: "0" });
    const event = transactionEvent(100n);
    event.event().body().v0().data(xdr.ScVal.scvSymbol("not-an-amount"));
    expect(
      getFeeEvents(metadata(4, { feeEvents: [event] }).toXDR("base64")),
    ).toBeNull();
  });
});

describe("Soroban resources", () => {
  it.each(["v1", "fee-bump"] as const)(
    "reads resources from %s envelopes",
    (kind) => {
      const envelope = transaction([invocationOperation()]).toEnvelope();
      envelope
        .v1()
        .tx()
        .ext(
          new xdr.TransactionExt(
            1,
            new xdr.SorobanTransactionData({
              ext: new xdr.SorobanTransactionDataExt(0),
              resources: new xdr.SorobanResources({
                footprint: new xdr.LedgerFootprint({
                  readOnly: [],
                  readWrite: [],
                }),
                instructions: 12345,
                diskReadBytes: 120,
                writeBytes: 80,
              }),
              resourceFee: xdr.Int64.fromString("9007199254740993"),
            }),
          ),
        );
      expect(
        parseSorobanResources(wrapEnvelope(envelope, kind).toXDR("base64")),
      ).toEqual({
        instructions: 12345,
        readBytes: 120,
        writeBytes: 80,
        resourceFeeStroops: "9007199254740993",
      });
    },
  );

  it("returns null when resources are absent or the envelope is invalid", () => {
    for (const kind of ["v0", "v1", "fee-bump"] as const) {
      expect(
        parseSorobanResources(
          wrapEnvelope(transaction().toEnvelope(), kind).toXDR("base64"),
        ),
      ).toBeNull();
    }
    expect(parseSorobanResources("bad-xdr")).toBeNull();
  });
});

describe("transaction preconditions", () => {
  it.each(["v0", "v1", "fee-bump"] as const)(
    "reads time bounds from %s",
    (kind) => {
      expect(
        parsePreconditions(
          wrapEnvelope(transaction().toEnvelope(), kind).toXDR("base64"),
        ),
      ).toEqual({ minTime: "123", maxTime: "456" });
    },
  );

  it.each([
    { min: "0", max: "456", expected: { minTime: null, maxTime: "456" } },
    { min: "123", max: "0", expected: { minTime: "123", maxTime: null } },
    { min: "0", max: "0", expected: null },
  ])("handles unbounded endpoints: $min/$max", ({ min, max, expected }) => {
    const envelope = transaction().toEnvelope();
    envelope
      .v1()
      .tx()
      .cond(
        xdr.Preconditions.precondTime(
          new xdr.TimeBounds({
            minTime: xdr.Uint64.fromString(min),
            maxTime: xdr.Uint64.fromString(max),
          }),
        ),
      );
    expect(parsePreconditions(envelope.toXDR("base64"))).toEqual(expected);
  });

  it.each([true, false])(
    "reads preconditions v2 with time bounds present=%s",
    (hasBounds) => {
      const envelope = transaction().toEnvelope();
      const bounds = envelope.v1().tx().cond().timeBounds();
      envelope
        .v1()
        .tx()
        .cond(
          xdr.Preconditions.precondV2(
            new xdr.PreconditionsV2({
              timeBounds: hasBounds ? bounds : null,
              ledgerBounds: null,
              minSeqNum: null,
              minSeqAge: xdr.Uint64.fromString("0"),
              minSeqLedgerGap: 0,
              extraSigners: [],
            }),
          ),
        );
      expect(parsePreconditions(envelope.toXDR("base64"))).toEqual(
        hasBounds ? { minTime: "123", maxTime: "456" } : null,
      );
    },
  );

  it("handles no preconditions and malformed input", () => {
    const envelope = transaction().toEnvelope();
    envelope.v1().tx().cond(xdr.Preconditions.precondNone());
    expect(parsePreconditions(envelope.toXDR("base64"))).toBeNull();
    expect(parsePreconditions("bad-xdr")).toBeNull();
  });
});

describe("ledger archives", () => {
  it.each([0, 1, 2] as const)(
    "reads the matching transaction from ledger-close metadata v%s",
    (version) => {
      const { batch, hash, expected } = ledgerBatch(version);
      expect(transactionMetaFromLedger(batch, hash)).toBe(expected.meta);
      expect(transactionRawFromLedger(batch, hash, NETWORK)).toEqual(expected);
    },
  );

  it.each([1, 2] as const)(
    "reads parallel transaction phases in ledger-close metadata v%s",
    (version) => {
      const { batch, hash, expected } = ledgerBatch(version, {
        parallel: true,
      });
      expect(transactionRawFromLedger(batch, hash, NETWORK)).toEqual(expected);
    },
  );

  it("does not pair a result with an unrelated envelope or network", () => {
    const { batch, hash } = ledgerBatch(2);
    expect(transactionRawFromLedger(batch, hash, "wrong network")).toBeNull();
    const noEnvelope = ledgerBatch(2, { envelopes: [] });
    expect(
      transactionRawFromLedger(noEnvelope.batch, noEnvelope.hash, NETWORK),
    ).toBeNull();
  });

  it("returns null for missing hashes, empty batches and corrupt archives", () => {
    const { batch } = ledgerBatch(2);
    const empty = new xdr.LedgerCloseMetaBatch({
      startSequence: 1,
      endSequence: 1,
      ledgerCloseMeta: [],
    }).toXDR();
    for (const input of [batch, empty, Buffer.from("bad-xdr")]) {
      expect(transactionMetaFromLedger(input, "ff".repeat(32))).toBeNull();
      expect(
        transactionRawFromLedger(input, "ff".repeat(32), NETWORK),
      ).toBeNull();
    }
  });
});

describe("transaction result decoding", () => {
  it.each([true, false])(
    "handles fee-bump results without operation failures: success=%s",
    (success) => {
      const inner = new xdr.InnerTransactionResultPair({
        transactionHash: ZERO_HASH,
        result: new xdr.InnerTransactionResult({
          feeCharged: xdr.Int64.fromString("100"),
          ext: new xdr.InnerTransactionResultExt(0),
          result: success
            ? xdr.InnerTransactionResultResult.txSuccess([
                xdr.OperationResult.opInner(
                  xdr.OperationResultTr.payment(
                    xdr.PaymentResult.paymentSuccess(),
                  ),
                ),
              ])
            : xdr.InnerTransactionResultResult.txBadSeq(),
        }),
      });
      const result = success
        ? xdr.TransactionResultResult.txFeeBumpInnerSuccess(inner)
        : xdr.TransactionResultResult.txFeeBumpInnerFailed(inner);
      expect(decodeTxError(transactionResult(result).toXDR("base64"))).toEqual({
        transactionCode: success
          ? "transaction fee bump inner success"
          : "transaction fee bump inner failed",
        operationCodes: [],
      });
    },
  );

  it("reports failing operations and omits successful ones", () => {
    const results = [
      xdr.OperationResult.opInner(
        xdr.OperationResultTr.payment(xdr.PaymentResult.paymentSuccess()),
      ),
      xdr.OperationResult.opInner(
        xdr.OperationResultTr.payment(xdr.PaymentResult.paymentUnderfunded()),
      ),
      xdr.OperationResult.opNoAccount(),
    ];
    expect(
      decodeTxError(
        transactionResult(xdr.TransactionResultResult.txFailed(results)).toXDR(
          "base64",
        ),
      ),
    ).toEqual({
      transactionCode: "transaction failed",
      operationCodes: ["payment underfunded", "operation no account"],
    });
  });

  it("reads transaction-level failures without operation results", () => {
    expect(
      decodeTxError(
        transactionResult(xdr.TransactionResultResult.txBadSeq()).toXDR(
          "base64",
        ),
      ),
    ).toEqual({ transactionCode: "transaction bad seq", operationCodes: [] });
    expect(decodeTxError(transactionResult().toXDR("base64"))).toEqual({
      transactionCode: "transaction success",
      operationCodes: [],
    });
    expect(decodeTxError("bad-xdr")).toBeNull();
  });

  it("keeps operation failure details inside a fee-bump result", () => {
    const inner = new xdr.InnerTransactionResultPair({
      transactionHash: ZERO_HASH,
      result: new xdr.InnerTransactionResult({
        feeCharged: xdr.Int64.fromString("100"),
        ext: new xdr.InnerTransactionResultExt(0),
        result: xdr.InnerTransactionResultResult.txFailed([
          xdr.OperationResult.opInner(
            xdr.OperationResultTr.payment(
              xdr.PaymentResult.paymentUnderfunded(),
            ),
          ),
        ]),
      }),
    });
    expect(
      decodeTxError(
        transactionResult(
          xdr.TransactionResultResult.txFeeBumpInnerFailed(inner),
        ).toXDR("base64"),
      ),
    ).toEqual({
      transactionCode: "transaction fee bump inner failed",
      operationCodes: ["payment underfunded"],
    });
  });
});

describe("memo display", () => {
  it.each([
    { type: undefined, value: "hello", expected: null },
    { type: "none", value: "hello", expected: null },
    { type: "text", value: undefined, expected: null },
    {
      type: "text",
      value: "hello 🌍",
      expected: { label: "Memo (text)", text: "hello 🌍" },
    },
    { type: "text", value: "", expected: { label: "Memo (text)", text: "" } },
    {
      type: "id",
      value: "18446744073709551615",
      expected: { label: "Memo (id)", text: "18446744073709551615" },
    },
    {
      type: "hash",
      value: Buffer.alloc(32, 255).toString("base64"),
      expected: { label: "Memo (hash)", text: "ff".repeat(32) },
    },
    {
      type: "return",
      value: Buffer.alloc(32, 1).toString("base64"),
      expected: { label: "Memo (return)", text: "01".repeat(32) },
    },
  ])("formats $type", ({ type, value, expected }) => {
    expect(memoDisplay(type, value)).toEqual(expected);
  });
});
