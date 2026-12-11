import "server-only";
import { Account, Contract, StrKey, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import { Api, Server } from "@stellar/stellar-sdk/rpc";
import { activeNetwork } from "./network";
import type { NetworkConfig } from "./config";
import { getContractQuerySpec } from "./contracts";
import type { QueryOutcome, QueryValue } from "./contractQuery";
import {
  QueryInputError,
  contractErrors,
  encodeArguments,
  explainSimulationError,
} from "./contractQueryCodec";
import { toDecodedValue, type DecodedValue } from "./xdrDecode";
import { limiter } from "./indexer/limit";
import { countSimulation } from "./indexer/readCounts";

// contract queries: the one thing that goes to an RPC, because only a node
// can run a contract's code. Nothing is signed or sent to the network

// mainnet's RPC is a paid one, so its address stays on the server and is used
// for nothing but this
function simulationRpcUrl(network: NetworkConfig): string | null {
  if (network.id === "mainnet") return process.env.MAINNET_SIMULATION_RPC_URL ?? network.rpcUrl;
  return network.rpcUrl;
}

/** Whether queries can run on the selected network. */
export async function contractQueriesAvailable(): Promise<boolean> {
  return simulationRpcUrl(await activeNetwork()) !== null;
}

// a simulation needs a sender but never checks that it exists: the all-zero account
const NOBODY = StrKey.encodeEd25519PublicKey(Buffer.alloc(32));

const inFlight = limiter(4);
const TIMEOUT_MS = 10_000;

function decoded(retval: Parameters<typeof scValToNative>[0]): DecodedValue {
  try {
    return toDecodedValue(scValToNative(retval));
  } catch {
    return { kind: "raw", text: retval.toXDR("base64") };
  }
}

/**
 * Asks a contract function for its answer by simulating the call. The inputs
 * are the form's values by input name; they are checked against the
 * contract's spec before anything leaves the server.
 */
export async function queryContract(
  contractId: string,
  functionName: string,
  args: Record<string, QueryValue>,
): Promise<QueryOutcome> {
  const network = await activeNetwork();
  const url = simulationRpcUrl(network);
  if (!url) {
    return { status: "unavailable", message: `Queries aren't available on ${network.label.toLowerCase()} yet.` };
  }
  if (!StrKey.isValidContract(contractId)) {
    return { status: "unavailable", message: "That isn't a contract address." };
  }
  let spec;
  try {
    spec = await getContractQuerySpec(contractId);
  } catch {
    spec = null;
  }
  const fn = spec?.functions.find((f) => f.name === functionName);
  if (!spec || !fn) {
    return {
      status: "unavailable",
      message: "Couldn't read this function from the contract's interface. Reload the page and try again.",
    };
  }

  let values;
  try {
    values = encodeArguments(fn, args, spec.types);
  } catch (error) {
    if (error instanceof QueryInputError) {
      return { status: "input", path: error.path, message: error.message };
    }
    return { status: "input", path: "", message: "One of the inputs couldn't be read." };
  }

  const tx = new TransactionBuilder(new Account(NOBODY, "0"), {
    fee: "100",
    networkPassphrase: network.passphrase,
  })
    .addOperation(new Contract(contractId).call(fn.name, ...values))
    .setTimeout(30)
    .build();

  const started = Date.now();
  const label = `[rpc] simulate ${contractId} ${fn.name}`;
  let sim: Api.SimulateTransactionResponse;
  try {
    sim = await inFlight(() =>
      new Server(url, { allowHttp: url.startsWith("http://"), timeout: TIMEOUT_MS }).simulateTransaction(tx),
    );
  } catch (error) {
    console.warn(`${label}: failed, ${error instanceof Error ? error.message : String(error)}`);
    countSimulation("failed");
    return { status: "unavailable", message: "The network didn't answer the query. Try again in a moment." };
  }

  if (Api.isSimulationError(sim) || !sim.result) {
    const raw = Api.isSimulationError(sim) ? sim.error : "The simulation returned no result.";
    console.info(`${label}: rejected ${Date.now() - started}ms`);
    countSimulation("rejected");
    return { status: "rejected", message: explainSimulationError(raw, contractErrors(spec)), raw };
  }

  console.info(`${label}: answered ${Date.now() - started}ms`);
  countSimulation("answered");
  let changesState = false;
  try {
    changesState = sim.transactionData.build().resources().footprint().readWrite().length > 0;
  } catch {
    // no footprint to read: nothing to say about writes
  }
  return {
    status: "ok",
    value: decoded(sim.result.retval),
    resultXdr: sim.result.retval.toXDR("base64"),
    changesState,
    ledger: sim.latestLedger,
  };
}
