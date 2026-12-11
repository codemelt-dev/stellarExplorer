import { describe, expect, it } from "vitest";
import { contract, scValToNative, xdr } from "@stellar/stellar-sdk";
import { emptyValue, type QueryNamedType, type QueryType, type QueryValue } from "./contractQuery";
import {
  QueryInputError,
  contractErrors,
  encodeArguments,
  explainSimulationError,
  querySpec,
  toScVal,
} from "./contractQueryCodec";

const G = "GC2B2DF4UJUT454A5DFY5QBUMNQ6S2PRKZGPFDZBJ6DVRO5LVMXOQEJL";
const C = "CAVZBJSSENTMZJW3K2PR66FTBPJTZBPRGO3PDFOVJYMHITFHTPKFCKYP";

const T = xdr.ScSpecTypeDef;
const input = (name: string, type: xdr.ScSpecTypeDef) => new xdr.ScSpecFunctionInputV0({ doc: "", name, type });
const named = (name: string) => T.scSpecTypeUdt(new xdr.ScSpecTypeUdt({ name }));

// a small lending-style contract: one struct, one union, one enum, its errors
const spec = new contract.Spec([
  xdr.ScSpecEntry.scSpecEntryFunctionV0(
    new xdr.ScSpecFunctionV0({
      doc: "How much an account holds.",
      name: "balance",
      inputs: [input("id", T.scSpecTypeAddress())],
      outputs: [T.scSpecTypeI128()],
    }),
  ),
  xdr.ScSpecEntry.scSpecEntryFunctionV0(
    new xdr.ScSpecFunctionV0({
      doc: "",
      name: "position",
      inputs: [
        input("key", named("PositionKey")),
        input("asset", named("Asset")),
        input("side", named("Side")),
        input("tags", T.scSpecTypeVec(new xdr.ScSpecTypeVec({ elementType: T.scSpecTypeSymbol() }))),
      ],
      outputs: [T.scSpecTypeVoid()],
    }),
  ),
  xdr.ScSpecEntry.scSpecEntryFunctionV0(
    new xdr.ScSpecFunctionV0({ doc: "", name: "__constructor", inputs: [], outputs: [] }),
  ),
  xdr.ScSpecEntry.scSpecEntryUdtStructV0(
    new xdr.ScSpecUdtStructV0({
      doc: "",
      lib: "",
      name: "PositionKey",
      fields: [
        new xdr.ScSpecUdtStructFieldV0({
          doc: "",
          name: "delegate",
          type: T.scSpecTypeOption(new xdr.ScSpecTypeOption({ valueType: T.scSpecTypeAddress() })),
        }),
        new xdr.ScSpecUdtStructFieldV0({ doc: "", name: "market", type: T.scSpecTypeU32() }),
        new xdr.ScSpecUdtStructFieldV0({ doc: "", name: "owner", type: T.scSpecTypeAddress() }),
      ],
    }),
  ),
  xdr.ScSpecEntry.scSpecEntryUdtUnionV0(
    new xdr.ScSpecUdtUnionV0({
      doc: "",
      lib: "",
      name: "Asset",
      cases: [
        xdr.ScSpecUdtUnionCaseV0.scSpecUdtUnionCaseVoidV0(
          new xdr.ScSpecUdtUnionCaseVoidV0({ doc: "", name: "Native" }),
        ),
        xdr.ScSpecUdtUnionCaseV0.scSpecUdtUnionCaseTupleV0(
          new xdr.ScSpecUdtUnionCaseTupleV0({ doc: "", name: "Other", type: [T.scSpecTypeSymbol()] }),
        ),
      ],
    }),
  ),
  xdr.ScSpecEntry.scSpecEntryUdtEnumV0(
    new xdr.ScSpecUdtEnumV0({
      doc: "",
      lib: "",
      name: "Side",
      cases: [
        new xdr.ScSpecUdtEnumCaseV0({ doc: "", name: "Lend", value: 0 }),
        new xdr.ScSpecUdtEnumCaseV0({ doc: "", name: "Borrow", value: 1 }),
      ],
    }),
  ),
  xdr.ScSpecEntry.scSpecEntryUdtErrorEnumV0(
    new xdr.ScSpecUdtErrorEnumV0({
      doc: "",
      lib: "",
      name: "Error",
      cases: [new xdr.ScSpecUdtErrorEnumCaseV0({ doc: "", name: "MarketNotFound", value: 64 })],
    }),
  ),
]);

const query = querySpec(spec);
const noTypes: Record<string, QueryNamedType> = {};

const failure = (run: () => unknown): { path: string; message: string } => {
  try {
    run();
  } catch (error) {
    if (error instanceof QueryInputError) return { path: error.path, message: error.message };
    throw error;
  }
  throw new Error("expected the input to be refused");
};

describe("querySpec", () => {
  it("lists the public functions with typed inputs", () => {
    expect(query.functions.map((f) => f.name)).toEqual(["balance", "position"]);
    expect(query.functions[0]).toEqual({
      name: "balance",
      doc: "How much an account holds.",
      inputs: [{ name: "id", type: { kind: "address", muxed: false }, label: "Address" }],
      outputs: ["I128"],
    });
  });

  it("describes the contract's own types", () => {
    expect(query.types.PositionKey).toEqual({
      kind: "struct",
      fields: [
        { name: "delegate", type: { kind: "option", of: { kind: "address", muxed: false } } },
        { name: "market", type: { kind: "int", bits: 32, signed: false } },
        { name: "owner", type: { kind: "address", muxed: false } },
      ],
    });
    expect(query.types.Asset).toEqual({
      kind: "union",
      cases: [
        { name: "Native", values: [] },
        { name: "Other", values: [{ kind: "symbol" }] },
      ],
    });
    expect(query.types.Side).toMatchObject({ kind: "enum", error: false });
    expect(query.types.Error).toMatchObject({ kind: "enum", error: true });
  });

  it("starts a form with values the form can draw", () => {
    const position = query.functions[1];
    expect(position.inputs.map((i) => emptyValue(i.type, query.types))).toEqual([
      { delegate: null, market: "", owner: "" },
      { case: "Native", values: [] },
      0,
      [],
    ]);
  });
});

describe("encoding inputs", () => {
  const int = (bits: 32 | 64 | 128 | 256, signed: boolean): QueryType => ({ kind: "int", bits, signed });
  const encode = (type: QueryType, value: QueryValue) => toScVal(type, value, noTypes, "x");

  it("numbers of every width, from their digits", () => {
    expect(encode(int(32, false), "4294967295").switch().name).toBe("scvU32");
    expect(scValToNative(encode(int(32, true), "-7"))).toBe(-7);
    expect(scValToNative(encode(int(64, false), "18446744073709551615"))).toBe(18446744073709551615n);
    expect(encode(int(128, true), " -170141183460469231731687303715884105728 ").switch().name).toBe("scvI128");
    expect(scValToNative(encode(int(256, false), "1"))).toBe(1n);
    expect(encode({ kind: "int", bits: 64, signed: false, as: "timepoint" }, "1765238400").switch().name).toBe(
      "scvTimepoint",
    );
  });

  it("refuses numbers that don't fit, saying why", () => {
    expect(failure(() => encode(int(32, false), "")).message).toBe("Enter a number.");
    expect(failure(() => encode(int(32, false), "1.5")).message).toBe("Needs a whole number, digits only.");
    expect(failure(() => encode(int(64, false), "-1")).message).toBe("Can't be negative.");
    expect(failure(() => encode(int(32, false), "4294967296")).message).toBe(
      "Out of range for u32: 0 to 4294967295.",
    );
    expect(failure(() => encode(int(128, true), "170141183460469231731687303715884105728")).message).toContain(
      "Out of range for i128",
    );
  });

  it("addresses: accounts and contracts, nothing else", () => {
    const address: QueryType = { kind: "address", muxed: false };
    expect(scValToNative(encode(address, G))).toBe(G);
    expect(scValToNative(encode(address, ` ${C} `))).toBe(C);
    expect(failure(() => encode(address, "")).message).toBe("Enter an address.");
    expect(failure(() => encode(address, "GABC")).message).toContain("Not a valid address");
  });

  it("bytes from hex, with the length a fixed size asks for", () => {
    expect(Buffer.from(scValToNative(encode({ kind: "bytes", length: null }, "0xdeadBEEF"))).toString("hex")).toBe(
      "deadbeef",
    );
    expect(failure(() => encode({ kind: "bytes", length: null }, "xyz")).message).toContain("Needs hex");
    expect(failure(() => encode({ kind: "bytes", length: 32 }, "abcd")).message).toBe(
      "Needs exactly 32 bytes (64 hex characters), this has 2.",
    );
  });

  it("text, symbols, booleans and empty options", () => {
    expect(scValToNative(encode({ kind: "string" }, "hello world"))).toBe("hello world");
    expect(encode({ kind: "symbol" }, "transfer").switch().name).toBe("scvSymbol");
    expect(failure(() => encode({ kind: "symbol" }, "not a symbol!")).message).toContain("32 letters");
    expect(scValToNative(encode({ kind: "bool" }, true))).toBe(true);
    expect(encode({ kind: "option", of: int(32, false) }, null).switch().name).toBe("scvVoid");
    expect(scValToNative(encode({ kind: "option", of: int(32, false) }, "5"))).toBe(5);
  });

  it("maps go out with their keys in order", () => {
    const map = encode({ kind: "map", key: int(32, false), value: { kind: "string" } }, [
      ["10", "ten"],
      ["9", "nine"],
    ]);
    expect(map.map()!.map((e) => scValToNative(e.key()))).toEqual([9, 10]);
  });

  it("names the field an error is about, however deep", () => {
    const vec: QueryType = { kind: "vec", of: { kind: "address", muxed: false } };
    expect(failure(() => toScVal(vec, [G, "bad"], noTypes, "owners")).path).toBe("owners[1]");
    const map: QueryType = { kind: "map", key: { kind: "symbol" }, value: int(32, false) };
    expect(failure(() => toScVal(map, [["a", "1"], ["b", "x"]], noTypes, "limits")).path).toBe("limits[1].value");
  });
});

describe("a contract's own types", () => {
  const position = query.functions[1];
  const args = {
    key: { owner: G, market: "3", delegate: null },
    asset: { case: "Other", values: ["USD"] },
    side: 1,
    tags: ["a", "b"],
  };

  it("a struct is a map by field name, a union its case then values, an enum its number", () => {
    const [key, asset, side, tags] = encodeArguments(position, args, query.types);
    // fields sorted by name, the order the network keeps maps in
    expect(key.map()!.map((e) => e.key().sym().toString())).toEqual(["delegate", "market", "owner"]);
    expect(scValToNative(key)).toEqual({ delegate: null, market: 3, owner: G });
    expect(scValToNative(asset)).toEqual(["Other", "USD"]);
    expect(scValToNative(side)).toBe(1);
    expect(scValToNative(tags)).toEqual(["a", "b"]);
  });

  it("matches what the SDK builds from the same spec", () => {
    const ours = encodeArguments(position, args, query.types);
    const theirs = spec.funcArgsToScVals("position", {
      key: { owner: G, market: 3, delegate: undefined },
      asset: { tag: "Other", values: ["USD"] },
      side: 1,
      tags: ["a", "b"],
    });
    expect(ours.map((v) => v.toXDR("base64"))).toEqual(theirs.map((v) => v.toXDR("base64")));
  });

  it("points at the field inside a struct or union that is wrong", () => {
    const bad = (change: Record<string, QueryValue>) =>
      failure(() => encodeArguments(position, { ...args, ...change }, query.types));
    expect(bad({ key: { owner: "nope", market: "3", delegate: null } }).path).toBe("key.owner");
    expect(bad({ key: { owner: G, market: "3", delegate: "nope" } }).path).toBe("key.delegate");
    expect(bad({ asset: { case: "Other", values: ["bad symbol!"] } }).path).toBe("asset.0");
    expect(bad({ asset: { case: "Gold", values: [] } })).toEqual({ path: "asset", message: "Pick one of the options." });
    expect(bad({ side: 7 }).path).toBe("side");
  });
});

describe("explainSimulationError", () => {
  const errors = contractErrors(query);

  it("names the contract's own error when its spec does", () => {
    expect(explainSimulationError("HostError: Error(Contract, #64)", errors)).toBe(
      "The contract answered with its error MarketNotFound (#64).",
    );
    expect(explainSimulationError("HostError: Error(Contract, #9)", errors)).toContain("error #9");
  });

  it("says in a sentence what the host refused", () => {
    expect(explainSimulationError("HostError: Error(WasmVm, InvalidAction)", errors)).toContain(
      "stopped without an answer",
    );
    expect(explainSimulationError("HostError: Error(Auth, InvalidAction)", errors)).toContain("signature");
    expect(explainSimulationError("HostError: Error(Storage, MissingValue)", errors)).toContain("isn't on the ledger");
    expect(explainSimulationError("something new", errors)).toBe("The contract didn't answer this call.");
  });
});
