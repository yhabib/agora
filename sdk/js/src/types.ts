/** What the user is reporting. */
export type AgoraKind = "bug" | "feature" | "question" | "general";

/** Where the team has put the feedback. */
export type AgoraStatus = "new" | "planned" | "inProgress" | "done" | "declined";

/** `"team"` for the developer's replies, `"user"` for the submitter's follow-ups. */
export type AgoraAuthor = "team" | "user";

/** Free-form string key/values attached to a submission (≤ 20 keys, key ≤ 50, value ≤ 500 chars). */
export type AgoraMetadata = Record<string, string>;

export interface AgoraSubmission {
  /** Default "general". */
  kind?: AgoraKind;
  /** Required, 1–5000 characters after trimming. */
  message: string;
  /** Optional, ≤ 200 characters. */
  title?: string;
  /** Optional, ≤ 100 characters. */
  name?: string;
  /** Optional, ≤ 254 characters, must contain "@". */
  email?: string;
  /** Your app's own user reference, ≤ 200 characters. */
  userId?: string;
  /**
   * Extra key/values. Merged over the client's `defaultMetadata` and the automatic
   * metadata. Non-string values are converted with `String()`; `null`/`undefined` drop the key.
   */
  metadata?: Record<string, string | number | boolean | null | undefined>;
  /** Honeypot. Wire this to a hidden form field; bots fill it, humans don't. */
  website?: string;
}

/** What the client keeps on the device for each submission. */
export interface AgoraReceipt {
  id: number;
  /** Thread token (`agt_…`). The server never returns it again. */
  token: string;
  kind: AgoraKind;
  /** Title as submitted, or the first line of the message. Handy for offline lists. */
  title: string;
  /** ms since epoch, server time. */
  createdAt: number;
  /** Server time (ms) of the newest team message the user has seen. 0 = none seen. */
  lastSeenAt: number;
}

export interface AgoraMessage {
  id: number;
  author: AgoraAuthor;
  body: string;
  /** ms since epoch. */
  createdAt: number;
}

export interface AgoraThread {
  id: number;
  projectId: string;
  kind: AgoraKind;
  status: AgoraStatus;
  title: string;
  message: string;
  createdAt: number;
  updatedAt: number;
  messages: AgoraMessage[];
}

/** A thread from `listMyThreads()` / `checkForReplies()`, with its unread team-reply count. */
export interface AgoraThreadSummary extends AgoraThread {
  /** Team messages newer than the last time you called `markSeen(id)`. */
  unreadCount: number;
}

/**
 * Where receipts (id + token) are kept. `localStorage`, React Native's `AsyncStorage`
 * and most key/value stores already match this shape, sync or async.
 */
export interface AgoraStorage {
  getItem(key: string): string | null | undefined | Promise<string | null | undefined>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem?(key: string): void | Promise<void>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface AgoraOptions {
  /** The backend canister URL, e.g. `https://<backend-id>.icp.net`. A trailing `/api/v1` is fine too. */
  endpoint: string;
  /** Publishable project key, `agp_…`. */
  apiKey: string;
  /** Where receipts are kept. Default: `localStorage` when available, otherwise in memory. */
  storage?: AgoraStorage;
  /**
   * Storage namespace. Default: the first 12 characters of `apiKey`.
   * Set a fixed value (e.g. your project id) if you plan to rotate the API key,
   * so users keep their threads after the rotation.
   */
  namespace?: string;
  /** Custom fetch (tests, polyfills, instrumentation). Default: `globalThis.fetch`. */
  fetch?: FetchLike;
  /** Per-request timeout in ms. Default 15000. `0` disables it. */
  timeoutMs?: number;
  /** Metadata sent with every submission (e.g. `{ appVersion: "1.4.2" }`). `null` removes an automatic key. */
  defaultMetadata?: AgoraSubmission["metadata"];
  /**
   * Collect platform/os/browser/locale/timezone/url automatically in browsers
   * and React Native. The URL is sent without query string or hash. Default true.
   */
  autoMetadata?: boolean;
}

export interface RequestOptions {
  /** Abort the request. Combined with the client timeout. */
  signal?: AbortSignal;
}
