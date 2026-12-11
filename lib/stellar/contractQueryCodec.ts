import { Address, StrKey, nativeToScVal, scValToNative, xdr, type contract } from "@stellar/stellar-sdk";
import { scSpecTypeName } from "./contractDecode";
import {
  fieldPath,
  itemPath,
  type QueryFunction,
  type QueryNamedType,
  type QuerySpec,
  type QueryType,
  type QueryValue,
} from "./contractQuery";

// the two directions of a contract query: a contract's spec into what the form
// draws, and what the form holds into the values the contract is called with

const INTS: Record<string, Extract<QueryType, { kind: "int" }>> = {
  scSpecTypeU32: { kind: "int", bits: 32, signed: false },
  scSpecTypeI32: { kind: "int", bits: 32, signed: true },
  scSpecTypeU64: { kind: "int", bits: 64, signed: false },
  scSpecTypeI64: { kind: "int", bits: 64, signed: true },
  scSpecTypeTimepoint: { kind: "int", bits: 64, signed: false, as: "timepoint" },
  scSpecTypeDuration: { kind: "int", bits: 64, signed: false, as: "duration" },
  scSpecTypeU128: { kind: "int", bits: 128, signed: false },
  scSpecTypeI128: { kind: "int", bits: 128, signed: true },
  scSpecTypeU256: { kind: "int", bits: 256, signed: false },
  scSpecTypeI256: { kind: "int", bits: 256, signed: true },
};

function queryType(type: xdr.ScSpecTypeDef): QueryType {
  const name = type.switch().name;
  if (INTS[name]) return INTS[name];
  switch (name) {
    case "scSpecTypeBool":
      return { kind: "bool" };
    case "scSpecTypeVoid":
      return { kind: "void" };
    case "scSpecTypeString":
      return { kind: "string" };
    case "scSpecTypeSymbol":
      return { kind: "symbol" };
    case "scSpecTypeAddress":
      return { kind: "address", muxed: false };
    case "scSpecTypeMuxedAddress":
      return { kind: "address", muxed: true };
    case "scSpecTypeBytes":
      return { kind: "bytes", length: null };
    case "scSpecTypeBytesN":
      return { kind: "bytes", length: type.bytesN().n() };
    case "scSpecTypeOption":
      return { kind: "option", of: queryType(type.option().valueType()) };
    case "scSpecTypeVec":
      return { kind: "vec", of: queryType(type.vec().elementType()) };
    case "scSpecTypeMap":
      return {
        kind: "map",
        key: queryType(type.map().keyType()),
        value: queryType(type.map().valueType()),
      };
    case "scSpecTypeTuple":
      return { kind: "tuple", of: type.tuple().valueTypes().map(queryType) };
    case "scSpecTypeUdt":
      return { kind: "named", name: type.udt().name().toString() };
    default:
      // Val, Error and Result have no one shape a form could ask for
      return { kind: "unsupported", name: scSpecTypeName(type) };
  }
}

function namedType(entry: xdr.ScSpecEntry): [string, QueryNamedType] | null {
  switch (entry.switch().name) {
    case "scSpecEntryUdtStructV0": {
      const struct = entry.udtStructV0();
      const fields = struct.fields().map((f) => ({
        name: f.name().toString(),
        type: queryType(f.type()),
      }));
      // a tuple struct names its fields 0, 1, 2 and travels as a list
      const positional = fields.length > 0 && fields.every((f, i) => f.name === String(i));
      return [
        struct.name().toString(),
        positional
          ? { kind: "tupleStruct", fields: fields.map((f) => f.type) }
          : { kind: "struct", fields },
      ];
    }
    case "scSpecEntryUdtUnionV0": {
      const union = entry.udtUnionV0();
      const cases = union.cases().map((c) =>
        c.switch().name === "scSpecUdtUnionCaseVoidV0"
          ? { name: c.voidCase().name().toString(), values: [] }
          : {
              name: c.tupleCase().name().toString(),
              values: c.tupleCase().type().map(queryType),
            },
      );
      return [union.name().toString(), { kind: "union", cases }];
    }
    case "scSpecEntryUdtEnumV0": {
      const list = entry.udtEnumV0();
      const cases = list.cases().map((c) => ({ name: c.name().toString(), value: c.value() }));
      return [list.name().toString(), { kind: "enum", error: false, cases }];
    }
    case "scSpecEntryUdtErrorEnumV0": {
      const list = entry.udtErrorEnumV0();
      const cases = list.cases().map((c) => ({ name: c.name().toString(), value: c.value() }));
      return [list.name().toString(), { kind: "enum", error: true, cases }];
    }
    default:
      return null;
  }
}

// docs are the contract author's free text: keep them short
const DOC_LENGTH = 400;

/** Everything a query form needs from a contract's spec. */
export function querySpec(spec: contract.Spec): QuerySpec {
  const functions: QueryFunction[] = spec
    .funcs()
    .map((fn) => ({
      name: fn.name().toString(),
      doc: fn.doc().toString().trim().slice(0, DOC_LENGTH),
      inputs: fn.inputs().map((input) => ({
        name: input.name().toString(),
        type: queryType(input.type()),
        label: scSpecTypeName(input.type()),
      })),
      outputs: fn.outputs().map(scSpecTypeName),
    }))
    .filter((fn) => !fn.name.startsWith("__"));
  const types: Record<string, QueryNamedType> = {};
  for (const entry of spec.entries) {
    try {
      const named = namedType(entry);
      if (named) types[named[0]] = named[1];
    } catch {
      // an entry this SDK can't read: the inputs that use it say so
    }
  }
  return { functions, types };
}

/** An input that can't be read as its type. `path` names the field it is about. */
export class QueryInputError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

function intName(type: Extract<QueryType, { kind: "int" }>): string {
  return type.as ?? `${type.signed ? "i" : "u"}${type.bits}`;
}

function encodeInt(type: Extract<QueryType, { kind: "int" }>, value: QueryValue, path: string): xdr.ScVal {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (text === "") throw new QueryInputError(path, "Enter a number.");
  if (!/^[+-]?\d+$/.test(text)) {
    throw new QueryInputError(path, "Needs a whole number, digits only.");
  }
  const number = BigInt(text);
  const max = (1n << BigInt(type.signed ? type.bits - 1 : type.bits)) - 1n;
  const min = type.signed ? -max - 1n : 0n;
  if (number < min && !type.signed) throw new QueryInputError(path, "Can't be negative.");
  if (number < min || number > max) {
    throw new QueryInputError(path, `Out of range for ${intName(type)}: ${min} to ${max}.`);
  }
  if (type.as === "timepoint") return xdr.ScVal.scvTimepoint(xdr.Uint64.fromString(number.toString()));
  if (type.as === "duration") return xdr.ScVal.scvDuration(xdr.Uint64.fromString(number.toString()));
  if (type.bits === 32) {
    return type.signed ? xdr.ScVal.scvI32(Number(number)) : xdr.ScVal.scvU32(Number(number));
  }
  return nativeToScVal(number, { type: intName(type) as "u64" | "i64" | "u128" | "i128" | "u256" | "i256" });
}

function encodeAddress(muxed: boolean, value: QueryValue, path: string): xdr.ScVal {
  const text = typeof value === "string" ? value.trim() : "";
  if (text === "") throw new QueryInputError(path, "Enter an address.");
  const known =
    StrKey.isValidEd25519PublicKey(text) ||
    StrKey.isValidContract(text) ||
    (muxed && StrKey.isValidMed25519PublicKey(text));
  if (!known) {
    throw new QueryInputError(
      path,
      muxed
        ? "Not a valid address. It has 56 characters and starts with G or C, or 69 starting with M."
        : "Not a valid address. It has 56 characters and starts with G (account) or C (contract).",
    );
  }
  try {
    return Address.fromString(text).toScVal();
  } catch {
    throw new QueryInputError(path, "Not a valid address.");
  }
}

function encodeBytes(length: number | null, value: QueryValue, path: string): xdr.ScVal {
  const hex = (typeof value === "string" ? value.trim() : "").replace(/^0x/i, "");
  if (!/^([0-9a-fA-F]{2})*$/.test(hex)) {
    throw new QueryInputError(path, "Needs hex: pairs of the characters 0-9 and a-f.");
  }
  const bytes = Buffer.from(hex, "hex");
  if (length !== null && bytes.length !== length) {
    throw new QueryInputError(
      path,
      `Needs exactly ${length} bytes (${length * 2} hex characters), this has ${bytes.length}.`,
    );
  }
  return xdr.ScVal.scvBytes(bytes);
}

const list = (value: QueryValue): QueryValue[] => (Array.isArray(value) ? value : []);

// the network wants map keys in order. Numbers by size, text and bytes by
// their bytes, anything else by its encoding
function compareKeys(a: xdr.ScVal, b: xdr.ScVal): number {
  const kind = a.switch().name;
  if (kind === b.switch().name) {
    switch (kind) {
      case "scvSymbol":
      case "scvString":
      case "scvBytes":
        return Buffer.compare(Buffer.from(a.value() as Buffer), Buffer.from(b.value() as Buffer));
      case "scvU32":
      case "scvI32":
      case "scvU64":
      case "scvI64":
      case "scvU128":
      case "scvI128":
      case "scvU256":
      case "scvI256":
      case "scvTimepoint":
      case "scvDuration": {
        const [x, y] = [BigInt(scValToNative(a)), BigInt(scValToNative(b))];
        return x < y ? -1 : x > y ? 1 : 0;
      }
    }
  }
  return Buffer.compare(a.toXDR(), b.toXDR());
}

function mapOf(entries: Array<{ key: xdr.ScVal; val: xdr.ScVal }>): xdr.ScVal {
  return xdr.ScVal.scvMap(
    entries
      .sort((a, b) => compareKeys(a.key, b.key))
      .map((e) => new xdr.ScMapEntry(e)),
  );
}

/** One form value as the value the contract receives. Throws QueryInputError. */
export function toScVal(
  type: QueryType,
  value: QueryValue,
  types: Record<string, QueryNamedType>,
  path: string,
): xdr.ScVal {
  switch (type.kind) {
    case "bool":
      return xdr.ScVal.scvBool(value === true);
    case "void":
      return xdr.ScVal.scvVoid();
    case "int":
      return encodeInt(type, value, path);
    case "string":
      return xdr.ScVal.scvString(typeof value === "string" ? value : "");
    case "symbol": {
      const text = typeof value === "string" ? value.trim() : "";
      if (!/^[A-Za-z0-9_]{0,32}$/.test(text)) {
        throw new QueryInputError(path, "A symbol takes up to 32 letters, digits or underscores.");
      }
      return xdr.ScVal.scvSymbol(text);
    }
    case "address":
      return encodeAddress(type.muxed, value, path);
    case "bytes":
      return encodeBytes(type.length, value, path);
    case "option":
      return value === null || value === undefined
        ? xdr.ScVal.scvVoid()
        : toScVal(type.of, value, types, path);
    case "vec":
      return xdr.ScVal.scvVec(list(value).map((item, i) => toScVal(type.of, item, types, itemPath(path, i))));
    case "map":
      return mapOf(
        list(value).map((entry, i) => {
          const [key, val] = list(entry);
          return {
            key: toScVal(type.key, key ?? null, types, fieldPath(itemPath(path, i), "key")),
            val: toScVal(type.value, val ?? null, types, fieldPath(itemPath(path, i), "value")),
          };
        }),
      );
    case "tuple":
      return xdr.ScVal.scvVec(
        type.of.map((t, i) => toScVal(t, list(value)[i] ?? null, types, fieldPath(path, i))),
      );
    case "named":
      return encodeNamed(type.name, value, types, path);
    case "unsupported":
      throw new QueryInputError(path, `A ${type.name} input can't be filled in a form yet.`);
  }
}

function encodeNamed(
  name: string,
  value: QueryValue,
  types: Record<string, QueryNamedType>,
  path: string,
): xdr.ScVal {
  const named = types[name];
  if (!named) throw new QueryInputError(path, `The contract doesn't describe its type ${name}.`);
  switch (named.kind) {
    case "struct": {
      const fields = value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
      return mapOf(
        named.fields.map((f) => ({
          key: xdr.ScVal.scvSymbol(f.name),
          val: toScVal(f.type, fields[f.name] ?? null, types, fieldPath(path, f.name)),
        })),
      );
    }
    case "tupleStruct":
      return xdr.ScVal.scvVec(
        named.fields.map((t, i) => toScVal(t, list(value)[i] ?? null, types, fieldPath(path, i))),
      );
    case "union": {
      const chosen = value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
      const unionCase = named.cases.find((c) => c.name === chosen.case);
      if (!unionCase) throw new QueryInputError(path, "Pick one of the options.");
      return xdr.ScVal.scvVec([
        xdr.ScVal.scvSymbol(unionCase.name),
        ...unionCase.values.map((t, i) =>
          toScVal(t, list(chosen.values)[i] ?? null, types, fieldPath(path, i)),
        ),
      ]);
    }
    case "enum": {
      const picked = named.cases.find((c) => c.value === Number(value));
      if (!picked || value === null || value === "") {
        throw new QueryInputError(path, "Pick one of the options.");
      }
      return named.error
        ? xdr.ScVal.scvError(xdr.ScError.sceContract(picked.value))
        : xdr.ScVal.scvU32(picked.value);
    }
  }
}

/** A function's inputs, in order, as the values it is called with. Throws QueryInputError. */
export function encodeArguments(
  fn: QueryFunction,
  args: Record<string, QueryValue>,
  types: Record<string, QueryNamedType>,
): xdr.ScVal[] {
  return fn.inputs.map((input) => toScVal(input.type, args[input.name] ?? null, types, input.name));
}

/** The contract's own errors by number, from its spec. */
export function contractErrors(spec: QuerySpec): Map<number, string> {
  const errors = new Map<number, string>();
  for (const named of Object.values(spec.types)) {
    if (named.kind === "enum" && named.error) {
      for (const c of named.cases) errors.set(c.value, c.name);
    }
  }
  return errors;
}

/** Why a simulated call failed, in a sentence. The raw error stays one click away. */
export function explainSimulationError(error: string, errors: Map<number, string>): string {
  const own = /Error\(Contract, #(\d+)\)/.exec(error);
  if (own) {
    const name = errors.get(Number(own[1]));
    return name
      ? `The contract answered with its error ${name} (#${own[1]}).`
      : `The contract answered with its error #${own[1]}. It doesn't publish what that number means.`;
  }
  if (/non-existent contract function/i.test(error)) {
    return "The contract has no function with this name. Its code may have changed: reload the page.";
  }
  if (/Error\(Auth,/.test(error)) {
    return "The contract asked for a signature this query can't give. This function only works inside a signed transaction.";
  }
  if (/Error\(Budget,/.test(error)) {
    return "The call needs more computing than one transaction is allowed.";
  }
  if (/Error\(Storage, MissingValue\)/.test(error)) {
    return "The contract looked for data that isn't on the ledger. It may be archived, or these inputs point at something that doesn't exist.";
  }
  if (/Error\(WasmVm, InvalidAction\)|UnreachableCodeReached/.test(error)) {
    return "The contract stopped without an answer. It usually does that when it doesn't accept the inputs.";
  }
  if (/Error\((Value|Object),/.test(error)) {
    return "The contract couldn't read one of the inputs as the type it expects.";
  }
  return "The contract didn't answer this call.";
}
