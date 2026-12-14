// a signed-in person's own data: who they are and the lists they keep.
// Plain JSON, the shape the pages draw from whatever ends up storing it

export type Plan = "free" | "pro";

export interface Viewer {
  name: string;
  email: string | null;
  /** The Stellar address they signed in with or linked, when there is one. */
  wallet: string | null;
  plan: Plan;
  /** ISO time. */
  joined: string;
  lastSignIn: string;
}

/** `limit` is null when the plan sets none. */
export interface Quota {
  used: number;
  limit: number | null;
}

export interface AccountUsage {
  watched: Quota;
  /** Alert rules across the watch list. */
  alerts: Quota;
  tags: Quota;
  notes: Quota;
  apiKeys: Quota;
  verified: Quota;
}

export type QuotaKey = keyof AccountUsage;

/** What sets an alert off on a watched contract. `fn` null is any function. */
export type AlertRule =
  | { kind: "any" }
  | { kind: "calls"; fn: string | null }
  | { kind: "event"; topic: string };

export interface WatchEntry {
  address: string;
  label: string | null;
  alerts: AlertRule[];
  added: string;
}

/** A name only its owner sees, shown in place of the address across the explorer. */
export interface NameTag {
  address: string;
  tag: string;
  note: string | null;
  added: string;
}

export interface TxNote {
  hash: string;
  note: string;
  added: string;
}

export interface ApiKey {
  id: string;
  name: string;
  /** The start of the key. The rest is shown once, when it is made. */
  prefix: string;
  created: string;
  lastUsed: string | null;
  callsToday: number;
}

export interface VerifiedAddress {
  address: string;
  verified: string;
}

/** Something a rule caught. */
export interface Alert {
  id: string;
  contract: string;
  rule: AlertRule;
  txHash: string;
  ledger: number;
  /** ISO time the ledger closed. */
  at: string;
  read: boolean;
}

type Piece = { text: string; data?: boolean };

/** A rule as the end of "Alert me when ...", in pieces so names render in the data face. */
export function alertSentence(rule: AlertRule): Piece[] {
  switch (rule.kind) {
    case "any":
      return [{ text: "anything happens on it" }];
    case "calls":
      return rule.fn === null
        ? [{ text: "any function is called" }]
        : [{ text: rule.fn, data: true }, { text: " is called" }];
    case "event":
      return [{ text: "it emits " }, { text: rule.topic, data: true }];
  }
}

/** What a caught alert says happened, read after the contract's address. */
export function alertHappened(rule: AlertRule): Piece[] {
  switch (rule.kind) {
    case "any":
      return [{ text: "had activity" }];
    case "calls":
      return rule.fn === null
        ? [{ text: "was called" }]
        : [{ text: "got a call to " }, { text: rule.fn, data: true }];
    case "event":
      return [{ text: "emitted " }, { text: rule.topic, data: true }];
  }
}
