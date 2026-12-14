import "server-only";
import {
  previewAlerts,
  previewKeys,
  previewNotes,
  previewTags,
  previewUsage,
  previewVerified,
  previewViewer,
  previewWatchList,
} from "./preview";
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

// the one place the pages ask who is signed in and for their lists. There is
// no sign-in yet, so everyone is signed out; the pages don't change when it lands

const preview = process.env.NODE_ENV !== "production" && process.env.ACCOUNT_PREVIEW === "1";

function mine<T>(sample: T): T | null {
  return preview ? sample : null;
}

/** Who is signed in. Null when nobody is. */
export async function getViewer(): Promise<Viewer | null> {
  return mine(previewViewer);
}

// each of these is null when nobody is signed in

export async function getUsage(): Promise<AccountUsage | null> {
  return mine(previewUsage);
}

export async function getWatchList(): Promise<WatchEntry[] | null> {
  return mine(previewWatchList);
}

/** What the rules caught, newest first. */
export async function getAlerts(): Promise<Alert[] | null> {
  return mine(previewAlerts);
}

export async function getNameTags(): Promise<NameTag[] | null> {
  return mine(previewTags);
}

export async function getTxNotes(): Promise<TxNote[] | null> {
  return mine(previewNotes);
}

export async function getApiKeys(): Promise<ApiKey[] | null> {
  return mine(previewKeys);
}

export async function getVerifiedAddresses(): Promise<VerifiedAddress[] | null> {
  return mine(previewVerified);
}
