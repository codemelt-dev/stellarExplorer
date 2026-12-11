import "server-only";

const READS = [
  "contract",
  "contract storage",
  "contract creation",
  "contract interface",
  "contract calls",
  "contract events",
  "contract older events",
  "contract wasm",
  "asset contract",
  "token",
  "other",
] as const;

/** What a read was for: a contract page section, an asset page's contract lookup, a token, or anything else. */
export type ReadKind = (typeof READS)[number];

const OUTCOMES = ["index", "not_found", "other_source", "failed"] as const;

/** Who answered, as the read's log line names it. */
export type ReadOutcome = (typeof OUTCOMES)[number];

declare global {
  // on globalThis, so the route and the pages share one tally even if this module is bundled twice
  var astrolabeIndexerReads: Map<string, number> | undefined;
}

const counts = (globalThis.astrolabeIndexerReads ??= new Map<string, number>());

const key = (read: ReadKind, outcome: ReadOutcome) => `${read}|${outcome}`;

export function countRead(read: ReadKind, outcome: ReadOutcome): void {
  counts.set(key(read, outcome), (counts.get(key(read, outcome)) ?? 0) + 1);
}

const SIMULATIONS = ["answered", "rejected", "failed"] as const;

/** How a contract query sent to the RPC ended: an answer, the contract's refusal, or no reply. */
export type SimulationOutcome = (typeof SIMULATIONS)[number];

// the only traffic the RPC carries, counted apart from the indexer's reads
export function countSimulation(outcome: SimulationOutcome): void {
  counts.set(`simulation|${outcome}`, (counts.get(`simulation|${outcome}`) ?? 0) + 1);
}

/** Every read since the server started, in Prometheus's text format. */
export function readCountsText(): string {
  const lines = [
    "# HELP astrolabe_indexer_reads_total Indexer reads since the server started, by what they were for and who answered.",
    "# TYPE astrolabe_indexer_reads_total counter",
  ];
  for (const read of READS) {
    for (const outcome of OUTCOMES) {
      lines.push(
        `astrolabe_indexer_reads_total{read="${read}",outcome="${outcome}"} ${counts.get(key(read, outcome)) ?? 0}`,
      );
    }
  }
  lines.push(
    "# HELP astrolabe_rpc_simulations_total Contract queries simulated through the RPC since the server started, by how they ended.",
    "# TYPE astrolabe_rpc_simulations_total counter",
  );
  for (const outcome of SIMULATIONS) {
    lines.push(
      `astrolabe_rpc_simulations_total{outcome="${outcome}"} ${counts.get(`simulation|${outcome}`) ?? 0}`,
    );
  }
  return lines.join("\n") + "\n";
}
