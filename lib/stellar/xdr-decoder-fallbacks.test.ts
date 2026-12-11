import { Address, xdr } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSorobanEvents,
  memoDisplay,
  parseSorobanInvocation,
} from "./xdrDecode";
import {
  CONTRACT,
  contractEvent,
  invocationOperation,
  metadata,
  transaction,
} from "./xdr-test-fixtures";

// Keep SDK fault injection isolated from the serialized-fixture suites. These
// tests exercise recovery from dependency failures and future SDK variants.
afterEach(() => {
  vi.restoreAllMocks();
});

function unconvertibleMap() {
  // Legal XDR supports a map as a map key. The SDK converts maps to JS objects;
  // this key has a non-callable toString, so JS property-key coercion fails.
  const key = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("toString"),
      val: xdr.ScVal.scvVoid(),
    }),
  ]);
  return xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key, val: xdr.ScVal.scvU32(7) }),
  ]);
}

describe("XDR decoder defensive fallbacks", () => {
  it("keeps raw topic XDR when one topic cannot be converted, preserving the rest", () => {
    const topic = unconvertibleMap();
    const event = contractEvent(
      [topic, xdr.ScVal.scvSymbol("readable")],
      xdr.ScVal.scvU32(42),
    );
    const input = metadata(4, { events: [event] }).toXDR("base64");

    expect(getSorobanEvents(input)).toEqual([
      {
        contractId: CONTRACT,
        topics: [
          { kind: "raw", text: topic.toXDR("base64") },
          { kind: "scalar", text: "readable", hint: "string" },
        ],
        data: { kind: "scalar", text: "42", hint: "number" },
      },
    ]);
  });

  it("marks unconvertible event data as unreadable without losing topics or other events", () => {
    const event = contractEvent(
      [xdr.ScVal.scvSymbol("custom")],
      unconvertibleMap(),
    );
    const healthy = contractEvent([], xdr.ScVal.scvU32(42));
    const input = metadata(4, { events: [event, healthy] }).toXDR("base64");

    expect(getSorobanEvents(input)).toEqual([
      {
        contractId: CONTRACT,
        topics: [{ kind: "scalar", text: "custom", hint: "string" }],
        data: { kind: "raw", text: "unreadable" },
      },
      {
        contractId: CONTRACT,
        topics: [],
        data: { kind: "scalar", text: "42", hint: "number" },
      },
    ]);
  });

  it("retains event contents when the SDK cannot construct a contract address", () => {
    const event = contractEvent(
      [xdr.ScVal.scvSymbol("custom")],
      xdr.ScVal.scvU32(42),
    );
    const input = metadata(4, { events: [event, event] }).toXDR("base64");
    const convert = vi.spyOn(Address, "contract").mockImplementationOnce(() => {
      throw new Error("SDK address conversion failed");
    });

    const events = getSorobanEvents(input);

    expect(convert).toHaveBeenCalledTimes(2);
    expect(events).toEqual([
      {
        contractId: null,
        topics: [{ kind: "scalar", text: "custom", hint: "string" }],
        data: { kind: "scalar", text: "42", hint: "number" },
      },
      {
        contractId: CONTRACT,
        topics: [{ kind: "scalar", text: "custom", hint: "string" }],
        data: { kind: "scalar", text: "42", hint: "number" },
      },
    ]);
  });

  it("returns null for a host-function variant introduced by a future SDK", () => {
    const input = transaction([invocationOperation()]).toXDR();
    // The installed SDK rejects unknown wire discriminants during parsing.
    // Override only the parsed function's discriminant to simulate a newer SDK
    // successfully reading an operation this application does not yet support.
    const discriminant = vi
      .spyOn(xdr.HostFunction.prototype, "switch")
      .mockReturnValueOnce({
        name: "hostFunctionTypeFuture",
        value: 999,
      } as unknown as xdr.HostFunctionType);

    expect(parseSorobanInvocation(input, 0)).toBeNull();
    expect(discriminant).toHaveBeenCalledOnce();
  });

  it("preserves the original memo when buffer conversion fails", () => {
    const value = Buffer.alloc(32, 255).toString("base64");
    const convert = vi.spyOn(Buffer, "from").mockImplementationOnce(() => {
      throw new Error("Buffer conversion failed");
    });

    const result = memoDisplay("hash", value);

    expect(convert).toHaveBeenCalledWith(value, "base64");
    expect(result).toEqual({ label: "Memo (hash)", text: value });
  });
});
