import type {
  AccountUsage,
  Alert,
  ApiKey,
  NameTag,
  TxNote,
  VerifiedAddress,
  Viewer,
  WatchEntry,
} from "./types";

// a made-up account for looking at the pages while there is no sign-in.
// Dev only, behind ACCOUNT_PREVIEW=1; production never reads this

export const previewViewer: Viewer = {
  name: "Sample account",
  email: "sample@example.com",
  wallet: "GBTB3MJPQKPIWLYX34IKBE7ENT46ZDVQGPAVHGBDOMNA4HP6Q2KKJFLH",
  plan: "free",
  joined: "2026-11-20T09:12:00Z",
  lastSignIn: "2026-12-14T14:56:30Z",
};

export const previewWatchList: WatchEntry[] = [
  {
    address: "CA6PUJLBYKZKUEKLZJMKBZLEKP2OTHANDEOWSFF44FTSYLKQPIICCJBE",
    label: "XLM / USDC pool",
    alerts: [
      { kind: "calls", fn: "swap" },
      { kind: "event", topic: "withdraw" },
    ],
    added: "2026-12-02T10:00:00Z",
  },
  {
    address: "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN",
    label: "Price oracle",
    alerts: [{ kind: "any" }],
    added: "2026-11-21T08:30:00Z",
  },
  {
    address: "CDC5ZX53PWDPVS5AGZPHJ6WHFPB66AZFFEHK4NCFH2AR7ZZQUKOGJFGB",
    label: null,
    alerts: [],
    added: "2026-11-20T09:40:00Z",
  },
];

const POOL = previewWatchList[0].address;
const ORACLE = previewWatchList[1].address;

export const previewAlerts: Alert[] = [
  {
    id: "alert_3",
    contract: POOL,
    rule: { kind: "calls", fn: "swap" },
    txHash: "cdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcdcd",
    ledger: 65942650,
    at: "2026-12-14T14:52:10Z",
    read: false,
  },
  {
    id: "alert_2",
    contract: ORACLE,
    rule: { kind: "any" },
    txHash: "efefefefefefefefefefefefefefefefefefefefefefefefefefefefefefefef",
    ledger: 65942112,
    at: "2026-12-14T14:05:44Z",
    read: false,
  },
  {
    id: "alert_1",
    contract: POOL,
    rule: { kind: "event", topic: "withdraw" },
    txHash: "0101010101010101010101010101010101010101010101010101010101010101",
    ledger: 65930001,
    at: "2026-12-13T19:31:02Z",
    read: true,
  },
];

export const previewTags: NameTag[] = [
  {
    address: "GAVU7F5JQFKGWNJXAEML466TBS6J6APVWRWOVN5KWOTPBPMRFJF2NX5Y",
    tag: "Cold storage",
    note: "Moved here in November",
    added: "2026-12-05T16:20:00Z",
  },
  {
    address: "CAFJZQWSED6YAWZU3GWRTOCNPPCGBN32L7QV43XX5LZLFTK6JLN34DLN",
    tag: "Price oracle",
    note: null,
    added: "2026-11-28T11:05:00Z",
  },
];

export const previewNotes: TxNote[] = [
  {
    hash: "abababababababababababababababababababababababababababababababab",
    note: "Refund for the double payment on 3 December",
    added: "2026-12-04T12:00:00Z",
  },
];

export const previewKeys: ApiKey[] = [
  {
    id: "key_1",
    name: "Dashboard",
    prefix: "astro_live_8f3k",
    created: "2026-11-25T13:00:00Z",
    lastUsed: "2026-12-14T14:40:00Z",
    callsToday: 1284,
  },
];

export const previewVerified: VerifiedAddress[] = [
  {
    address: "GBTB3MJPQKPIWLYX34IKBE7ENT46ZDVQGPAVHGBDOMNA4HP6Q2KKJFLH",
    verified: "2026-11-20T09:13:00Z",
  },
];

export const previewUsage: AccountUsage = {
  watched: { used: previewWatchList.length, limit: 50 },
  alerts: { used: previewWatchList.reduce((n, w) => n + w.alerts.length, 0), limit: 100 },
  tags: { used: previewTags.length, limit: 5000 },
  notes: { used: previewNotes.length, limit: 10000 },
  apiKeys: { used: previewKeys.length, limit: 3 },
  verified: { used: previewVerified.length, limit: null },
};
