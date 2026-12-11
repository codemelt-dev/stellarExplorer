import type { DecodedValue } from "./xdrDecode";

// what a contract query form needs to know about a contract, as plain JSON so
// the server can hand it to the browser. No SDK in here

/** An input's type, as the form draws it. */
export type QueryType =
  | { kind: "bool" }
  | { kind: "int"; bits: 32 | 64 | 128 | 256; signed: boolean; as?: "timepoint" | "duration" }
  | { kind: "string" }
  | { kind: "symbol" }
  | { kind: "address"; muxed: boolean }
  /** `length` is set for fixed-size bytes. */
  | { kind: "bytes"; length: number | null }
  | { kind: "option"; of: QueryType }
  | { kind: "vec"; of: QueryType }
  | { kind: "map"; key: QueryType; value: QueryType }
  | { kind: "tuple"; of: QueryType[] }
  /** A type the contract defines, looked up by name in `QuerySpec.types`. */
  | { kind: "named"; name: string }
  | { kind: "void" }
  | { kind: "unsupported"; name: string };

/** A type the contract defines. */
export type QueryNamedType =
  | { kind: "struct"; fields: Array<{ name: string; type: QueryType }> }
  /** A struct whose fields have positions instead of names. */
  | { kind: "tupleStruct"; fields: QueryType[] }
  | { kind: "union"; cases: Array<{ name: string; values: QueryType[] }> }
  /** `error` marks an error enum, which travels as an error value, not a number. */
  | { kind: "enum"; error: boolean; cases: Array<{ name: string; value: number }> };

export interface QueryFunction {
  name: string;
  /** The contract author's own description, when the spec carries one. */
  doc: string;
  inputs: Array<{ name: string; type: QueryType; label: string }>;
  outputs: string[];
}

export interface QuerySpec {
  functions: QueryFunction[];
  types: Record<string, QueryNamedType>;
}

/**
 * What the form holds for an input, by type:
 *   bool: boolean. int: digits as a string. string, symbol, address: string.
 *   bytes: hex. option: null or the value. vec, tuple, tupleStruct: array.
 *   map: array of [key, value]. struct: object by field name.
 *   union: { case, values }. enum: the case's number. void: null.
 */
export type QueryValue =
  | null
  | boolean
  | number
  | string
  | QueryValue[]
  | { [name: string]: QueryValue };

/** A filled-in union: which case, and that case's values. */
export interface UnionValue {
  case: string;
  values: QueryValue[];
}

export type QueryOutcome =
  | {
      status: "ok";
      value: DecodedValue;
      /** The returned value as base64 XDR, raw on demand. */
      resultXdr: string;
      /** The call would write to the ledger if it were sent as a transaction. */
      changesState: boolean;
      ledger: number;
    }
  /** An input the form sent can't be read as its type. `path` names the field. */
  | { status: "input"; path: string; message: string }
  /** The contract or the network refused the call. `raw` is the error as it came. */
  | { status: "rejected"; message: string; raw: string }
  | { status: "unavailable"; message: string };

// one way to name a nested field, shared by the form and the encoder so an
// error finds the field it is about
export const fieldPath = (parent: string, name: string | number) => `${parent}.${name}`;
export const itemPath = (parent: string, index: number) => `${parent}[${index}]`;

const MAX_DEPTH = 8;

/** The value a fresh field starts with. */
export function emptyValue(
  type: QueryType,
  types: Record<string, QueryNamedType>,
  depth = 0,
): QueryValue {
  // a type that contains itself without an option or a list in between
  if (depth > MAX_DEPTH) return null;
  switch (type.kind) {
    case "bool":
      return false;
    case "int":
    case "string":
    case "symbol":
    case "address":
    case "bytes":
      return "";
    case "vec":
    case "map":
      return [];
    case "tuple":
      return type.of.map((t) => emptyValue(t, types, depth + 1));
    case "named": {
      const named = types[type.name];
      if (!named) return null;
      switch (named.kind) {
        case "struct":
          return Object.fromEntries(
            named.fields.map((f) => [f.name, emptyValue(f.type, types, depth + 1)]),
          );
        case "tupleStruct":
          return named.fields.map((t) => emptyValue(t, types, depth + 1));
        case "union":
          return named.cases[0] ? emptyUnion(named.cases[0], types, depth) : null;
        case "enum":
          return named.cases[0]?.value ?? null;
      }
    }
    // an option starts as "none"
    case "option":
    case "void":
    case "unsupported":
      return null;
  }
}

export function emptyUnion(
  unionCase: { name: string; values: QueryType[] },
  types: Record<string, QueryNamedType>,
  depth = 0,
): UnionValue & { [name: string]: QueryValue } {
  return {
    case: unionCase.name,
    values: unionCase.values.map((t) => emptyValue(t, types, depth + 1)),
  };
}

/** A type's name as the interface writes it: U32, Vec<Address>, a contract's own type by name. */
export function typeLabel(type: QueryType): string {
  switch (type.kind) {
    case "bool":
      return "Bool";
    case "int":
      return type.as === "timepoint"
        ? "Timepoint"
        : type.as === "duration"
          ? "Duration"
          : `${type.signed ? "I" : "U"}${type.bits}`;
    case "string":
      return "String";
    case "symbol":
      return "Symbol";
    case "address":
      return type.muxed ? "MuxedAddress" : "Address";
    case "bytes":
      return type.length === null ? "Bytes" : "BytesN";
    case "option":
      return `Option<${typeLabel(type.of)}>`;
    case "vec":
      return `Vec<${typeLabel(type.of)}>`;
    case "map":
      return `Map<${typeLabel(type.key)}, ${typeLabel(type.value)}>`;
    case "tuple":
      return "Tuple";
    case "named":
    case "unsupported":
      return type.name;
    case "void":
      return "Void";
  }
}
