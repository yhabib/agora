import { AgoraError } from "./errors.js";
import { collectAutoMetadata, mergeMetadata } from "./metadata.js";
import { defaultStorage } from "./storage.js";
import type {
  AgoraMessage,
  AgoraMetadata,
  AgoraOptions,
  AgoraReceipt,
  AgoraStorage,
  AgoraSubmission,
  AgoraThread,
  AgoraThreadSummary,
  FetchLike,
  RequestOptions,
} from "./types.js";

const DEFAULT_TIMEOUT_MS = 15_000;
const KINDS = new Set(["bug", "feature", "question", "general"]);

export interface AgoraClient {
  /** Sends feedback and stores the receipt (id + token) on the device. */
  submit(input: AgoraSubmission, options?: RequestOptions): Promise<AgoraReceipt>;
  /** Fetches one thread with the team's replies. Uses the stored token unless one is passed. */
  getThread(id: number, options?: RequestOptions & { token?: string }): Promise<AgoraThread>;
  /** Posts a follow-up from the user. Returns the created message. */
  reply(id: number, body: string, options?: RequestOptions & { token?: string }): Promise<AgoraMessage>;
  /**
   * Fetches every stored thread in parallel, newest first, each with `unreadCount`.
   * Threads the server no longer knows (deleted) are removed from storage.
   * Throws only if every fetch failed.
   */
  listMyThreads(options?: RequestOptions): Promise<AgoraThreadSummary[]>;
  /** Like `listMyThreads()`, plus the total number of unread team replies. */
  checkForReplies(options?: RequestOptions): Promise<{ unread: number; threads: AgoraThreadSummary[] }>;
  /**
   * Marks the team's replies on a thread as seen. Pass the thread you just showed
   * to avoid a request; otherwise the last fetched copy is used, or it is fetched.
   */
  markSeen(id: number, thread?: AgoraThread): Promise<void>;
  /** Receipts stored on this device, newest first. No network. */
  getReceipts(): Promise<AgoraReceipt[]>;
  /** Forgets one stored thread on this device (the feedback stays in Agora). */
  forget(id: number): Promise<void>;
  /** Forgets every stored thread on this device (e.g. on sign-out). */
  clear(): Promise<void>;
}

/** For the widget, which keeps its own key next to the receipts. Not part of the public API. */
export const clientStores = new WeakMap<
  AgoraClient,
  {
    storage: AgoraStorage;
    namespace: string;
    /** The metadata that a submission gets. `auto` counts as automatic metadata, and `metadata` wins over all. */
    metadata(metadata: AgoraSubmission["metadata"], auto?: AgoraMetadata): AgoraMetadata;
  }
>();

/** Counts team messages newer than what the user has seen. */
export function countUnread(thread: Pick<AgoraThread, "messages">, lastSeenAt: number): number {
  return thread.messages.filter((m) => m.author === "team" && m.createdAt > lastSeenAt).length;
}

function latestTeamMessageAt(thread: AgoraThread): number {
  let max = 0;
  for (const m of thread.messages) if (m.author === "team" && m.createdAt > max) max = m.createdAt;
  return max;
}

function deriveTitle(input: AgoraSubmission): string {
  const explicit = input.title?.trim();
  if (explicit) return explicit;
  const firstLine = input.message.trim().split(/\r?\n/, 1)[0] ?? "";
  return firstLine.length > 120 ? `${firstLine.slice(0, 119)}…` : firstLine;
}

function normalizeEndpoint(endpoint: string): string {
  let base = endpoint.trim().replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(base)) {
    throw new TypeError(`Agora: endpoint must be an http(s) URL, got "${endpoint}"`);
  }
  base = base.replace(/\/api\/v1$/, "");
  return `${base}/api/v1`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function assertThread(value: unknown): AgoraThread {
  if (!isObject(value) || typeof value.id !== "number" || !Array.isArray(value.messages)) {
    throw new AgoraError("invalid_response", "Unexpected thread payload from Agora", 200);
  }
  return value as unknown as AgoraThread;
}

export function createAgora(options: AgoraOptions): AgoraClient {
  if (!options || !options.apiKey) throw new TypeError("Agora: apiKey is required");
  const baseUrl = normalizeEndpoint(options.endpoint);
  const apiKey = options.apiKey.trim();
  const storage: AgoraStorage = options.storage ?? defaultStorage();
  const namespace = options.namespace ?? apiKey.slice(0, 12);
  const storageKey = `agora:${namespace}:receipts`;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const autoMetadata = options.autoMetadata ?? true;
  const fetchImpl: FetchLike | undefined =
    options.fetch ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : undefined);
  if (!fetchImpl) throw new TypeError("Agora: no global fetch; pass `fetch` in the options");

  // ── Receipt storage (cached for reads, writes serialized) ─────────────────────────
  let cache: AgoraReceipt[] | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const lastFetched = new Map<number, AgoraThread>();

  async function read(): Promise<AgoraReceipt[]> {
    let parsed: unknown;
    try {
      const raw = await storage.getItem(storageKey);
      parsed = raw ? JSON.parse(raw) : [];
    } catch {
      return cache ?? [];
    }
    return Array.isArray(parsed)
      ? parsed.filter(
          (r): r is AgoraReceipt =>
            isObject(r) && typeof r.id === "number" && typeof r.token === "string",
        )
      : [];
  }

  async function load(): Promise<AgoraReceipt[]> {
    if (cache) return cache;
    const stored = await read();
    // An update that ended first has the newer list.
    return (cache ??= stored);
  }

  /**
   * Runs read-modify-write updates one at a time so concurrent calls don't lose receipts.
   * It reads the storage each time, because another tab can add receipts or clear them.
   */
  function update(mutate: (receipts: AgoraReceipt[]) => AgoraReceipt[]): Promise<void> {
    const run = queue.then(async () => {
      const next = mutate(await read());
      cache = next;
      await storage.setItem(storageKey, JSON.stringify(next));
    });
    queue = run.catch(() => undefined);
    return run;
  }

  async function findReceipt(id: number): Promise<AgoraReceipt | undefined> {
    return (await load()).find((r) => r.id === id);
  }

  async function tokenFor(id: number, explicit?: string): Promise<string> {
    const token = explicit ?? (await findReceipt(id))?.token;
    if (!token) throw new AgoraError("no_token", `No stored token for feedback #${id}`);
    return token;
  }

  // ── HTTP ───────────────────────────────────────────────────────────────
  async function request<T>(
    method: "GET" | "POST",
    path: string,
    /** Credentials go in the query string: the IC HTTP gateway answers CORS preflights itself
     * and doesn't allow custom headers such as X-Agora-Key. */
    query: Record<string, string>,
    body: unknown,
    signal: AbortSignal | undefined,
  ): Promise<T> {
    const controller = new AbortController();
    let timedOut = false;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : undefined;
    const onAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", onAbort, { once: true });

    try {
      let response: Response;
      try {
        response = await fetchImpl!(`${baseUrl}${path}?${new URLSearchParams(query).toString()}`, {
          method,
          headers: {
            Accept: "application/json",
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (cause) {
        if (timedOut) throw new AgoraError("timeout", `Agora did not answer within ${timeoutMs} ms`, 0, { cause });
        if (signal?.aborted) throw new AgoraError("aborted", "The request was aborted", 0, { cause });
        throw new AgoraError("network_error", "Could not reach Agora", 0, { cause });
      }

      let text: string;
      try {
        text = await response.text();
      } catch (cause) {
        if (timedOut) throw new AgoraError("timeout", `Agora did not answer within ${timeoutMs} ms`, 0, { cause });
        if (signal?.aborted) throw new AgoraError("aborted", "The request was aborted", 0, { cause });
        throw new AgoraError("network_error", "Connection lost while reading the response", response.status, { cause });
      }
      let json: unknown;
      try {
        json = text ? JSON.parse(text) : undefined;
      } catch {
        json = undefined;
      }
      if (!response.ok) throw AgoraError.fromResponse(response.status, json);
      if (json === undefined) {
        throw new AgoraError("invalid_response", "Agora returned a non-JSON response", response.status);
      }
      return json as T;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  const metadataFor = (metadata: AgoraSubmission["metadata"], auto?: AgoraMetadata) =>
    mergeMetadata(autoMetadata ? { ...collectAutoMetadata(), ...auto } : undefined, options.defaultMetadata, metadata);

  // ── Public API ─────────────────────────────────────────────────────────
  async function getThread(id: number, opts: RequestOptions & { token?: string } = {}): Promise<AgoraThread> {
    const token = await tokenFor(id, opts.token);
    const thread = assertThread(
      await request<unknown>("GET", `/feedback/${encodeURIComponent(id)}`, { token }, undefined, opts.signal),
    );
    lastFetched.set(id, thread);
    return thread;
  }

  async function listMyThreads(opts: RequestOptions = {}): Promise<AgoraThreadSummary[]> {
    const receipts = await load();
    if (receipts.length === 0) return [];
    const results = await Promise.allSettled(receipts.map((r) => getThread(r.id, { token: r.token, signal: opts.signal })));

    const gone: number[] = [];
    const threads: AgoraThreadSummary[] = [];
    let firstError: unknown;
    results.forEach((result, i) => {
      const receipt = receipts[i]!;
      if (result.status === "fulfilled") {
        threads.push({ ...result.value, unreadCount: countUnread(result.value, receipt.lastSeenAt) });
      } else {
        const err = result.reason;
        if (err instanceof AgoraError && (err.code === "not_found" || err.code === "invalid_token")) {
          gone.push(receipt.id);
        } else {
          firstError ??= err;
        }
      }
    });
    if (gone.length) await update((all) => all.filter((r) => !gone.includes(r.id)));
    if (threads.length === 0 && firstError) throw firstError;
    return threads.sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
  }

  const client: AgoraClient = {
    async submit(input, opts = {}) {
      const kind = input?.kind ?? "general";
      if (!KINDS.has(kind)) {
        throw new AgoraError("bad_request", 'kind must be "bug", "feature", "question" or "general"');
      }
      const message = (input?.message ?? "").trim();
      if (!message) throw new AgoraError("bad_request", "message is required");

      const payload: Record<string, unknown> = { kind, message };
      for (const field of ["title", "name", "email", "userId"] as const) {
        const value = input[field]?.trim();
        if (value) payload[field] = value;
      }
      const metadata = metadataFor(input.metadata);
      if (Object.keys(metadata).length) payload.metadata = metadata;
      if (input.website) payload.website = input.website;

      const res = await request<{ id?: unknown; token?: unknown; createdAt?: unknown }>(
        "POST",
        "/feedback",
        { key: apiKey },
        payload,
        opts.signal,
      );
      if (typeof res.id !== "number" || typeof res.token !== "string") {
        throw new AgoraError("invalid_response", "Unexpected submission response from Agora", 201);
      }
      const receipt: AgoraReceipt = {
        id: res.id,
        token: res.token,
        kind,
        title: deriveTitle({ ...input, message }),
        createdAt: typeof res.createdAt === "number" ? res.createdAt : Date.now(),
        lastSeenAt: 0,
      };
      await update((all) => [receipt, ...all.filter((r) => r.id !== receipt.id)]);
      return receipt;
    },

    getThread,

    async reply(id, body, opts = {}) {
      const text = (body ?? "").trim();
      if (!text) throw new AgoraError("bad_request", "body is required");
      const token = await tokenFor(id, opts.token);
      const res = await request<{ message?: AgoraMessage }>(
        "POST",
        `/feedback/${encodeURIComponent(id)}/messages`,
        { token },
        { body: text },
        opts.signal,
      );
      if (!isObject(res.message) || typeof res.message.id !== "number") {
        throw new AgoraError("invalid_response", "Unexpected message response from Agora", 201);
      }
      const cached = lastFetched.get(id);
      if (cached) lastFetched.set(id, { ...cached, messages: [...cached.messages, res.message] });
      return res.message;
    },

    listMyThreads,

    async checkForReplies(opts = {}) {
      const threads = await listMyThreads(opts);
      return { unread: threads.reduce((n, t) => n + t.unreadCount, 0), threads };
    },

    async markSeen(id, thread) {
      if (!(await findReceipt(id))) return;
      const source = thread ?? lastFetched.get(id) ?? (await getThread(id));
      const seen = latestTeamMessageAt(source);
      await update((all) => all.map((r) => (r.id === id && seen > r.lastSeenAt ? { ...r, lastSeenAt: seen } : r)));
    },

    async getReceipts() {
      return [...(await load())].sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
    },

    async forget(id) {
      lastFetched.delete(id);
      await update((all) => all.filter((r) => r.id !== id));
    },

    async clear() {
      lastFetched.clear();
      await update(() => []);
    },
  };
  clientStores.set(client, { storage, namespace, metadata: metadataFor });
  return client;
}
