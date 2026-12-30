import { describe, expect, it, vi } from "vitest";
import { AgoraError, createAgora, memoryStorage, type AgoraStorage, type AgoraThread } from "../src/index.js";

const ENDPOINT = "https://abcde-aaaaa-aaaaa-aaaaa-cai.icp.net";
const KEY = "agp_0123456789abcdef0123456789abcdef";
const TOKEN = "agt_" + "a".repeat(48);

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function apiError(status: number, code: string, message = code): Response {
  return json(status, { error: { code, message } });
}

function thread(id: number, overrides: Partial<AgoraThread> = {}): AgoraThread {
  return {
    id,
    projectId: "gym-tracker",
    kind: "bug",
    status: "new",
    title: `Thread ${id}`,
    message: "The timer resets",
    createdAt: 1_762_600_000_000 + id,
    updatedAt: 1_762_600_000_000 + id,
    messages: [],
    ...overrides,
  };
}

function setup(handler: Handler, opts: { storage?: AgoraStorage; timeoutMs?: number } = {}) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => handler(url, init ?? {}));
  const storage = opts.storage ?? memoryStorage();
  const agora = createAgora({
    endpoint: ENDPOINT + "/",
    apiKey: KEY,
    fetch,
    storage,
    timeoutMs: opts.timeoutMs,
    autoMetadata: false,
    defaultMetadata: { appVersion: "1.4.2", platform: "web" },
  });
  return { agora, fetch, storage };
}

function headersOf(init: RequestInit): Record<string, string> {
  return init.headers as Record<string, string>;
}

describe("submit", () => {
  it("posts the documented payload and stores the receipt", async () => {
    const { agora, fetch, storage } = setup(() =>
      json(201, { id: 42, token: TOKEN, status: "new", createdAt: 1_762_600_000_000 }),
    );

    const receipt = await agora.submit({
      kind: "bug",
      message: "  The timer resets\nwhen I lock the phone  ",
      email: "ana@example.com",
      name: "  ",
      metadata: { screen: "timer", count: 3, platform: "ios", gone: undefined },
    });

    expect(receipt).toEqual({
      id: 42,
      token: TOKEN,
      kind: "bug",
      title: "The timer resets",
      createdAt: 1_762_600_000_000,
      lastSeenAt: 0,
    });

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`${ENDPOINT}/api/v1/feedback?key=${KEY}`);
    expect(init!.method).toBe("POST");
    expect(Object.keys(headersOf(init!)).sort()).toEqual(["Accept", "Content-Type"]);
    expect(headersOf(init!)["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init!.body as string)).toEqual({
      kind: "bug",
      message: "The timer resets\nwhen I lock the phone",
      email: "ana@example.com",
      metadata: { appVersion: "1.4.2", platform: "ios", screen: "timer", count: "3" },
    });

    const stored = JSON.parse((await storage.getItem("agora:agp_01234567:receipts"))!);
    expect(stored).toEqual([receipt]);
    expect(await agora.getReceipts()).toEqual([receipt]);
  });

  it("does not double the /api/v1 suffix", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json(201, { id: 1, token: TOKEN, status: "new", createdAt: 1 }));
    const agora = createAgora({ endpoint: `${ENDPOINT}/api/v1/`, apiKey: KEY, fetch, storage: memoryStorage() });
    await agora.submit({ kind: "general", message: "hi" });
    expect(fetch.mock.calls[0]![0]).toBe(`${ENDPOINT}/api/v1/feedback?key=${KEY}`);
  });

  it("sends the honeypot field when filled", async () => {
    const { agora, fetch } = setup(() => json(201, { id: 9, token: TOKEN, status: "new", createdAt: 1 }));
    await agora.submit({ kind: "general", message: "buy now", website: "http://spam" });
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string).website).toBe("http://spam");
  });

  it("rejects an empty message without a request", async () => {
    const { agora, fetch } = setup(() => json(201, {}));
    await expect(agora.submit({ kind: "bug", message: "   " })).rejects.toMatchObject({ code: "bad_request", status: 0 });
    await expect(agora.submit({ kind: "nope" as never, message: "x" })).rejects.toMatchObject({ code: "bad_request" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps concurrent receipts", async () => {
    let n = 0;
    const { agora } = setup(() => json(201, { id: ++n, token: TOKEN + n, status: "new", createdAt: n }));
    await Promise.all([1, 2, 3].map(() => agora.submit({ kind: "bug", message: "x" })));
    expect((await agora.getReceipts()).map((r) => r.id)).toEqual([3, 2, 1]);
  });

  it("rejects a malformed success body", async () => {
    const { agora } = setup(() => json(201, { ok: true }));
    await expect(agora.submit({ kind: "bug", message: "x" })).rejects.toMatchObject({ code: "invalid_response" });
  });
});

describe("error mapping", () => {
  const cases: Array<[number, string]> = [
    [400, "bad_request"],
    [401, "invalid_key"],
    [401, "invalid_token"],
    [403, "origin_not_allowed"],
    [403, "project_archived"],
    [404, "not_found"],
    [405, "method_not_allowed"],
    [413, "payload_too_large"],
    [429, "rate_limited"],
  ];

  it.each(cases)("HTTP %i → %s", async (status, code) => {
    const { agora } = setup(() => apiError(status, code, `msg for ${code}`));
    const err = await agora.submit({ kind: "bug", message: "x" }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AgoraError);
    expect(err).toMatchObject({ code, status, message: `msg for ${code}` });
    expect((err as AgoraError).retryable).toBe(code === "rate_limited");
  });

  it("falls back to the status when the body isn't an error envelope", async () => {
    const { agora } = setup(() => new Response("<html>gateway</html>", { status: 429 }));
    await expect(agora.submit({ kind: "bug", message: "x" })).rejects.toMatchObject({ code: "rate_limited", status: 429 });
  });

  it("maps unknown 5xx to http_error and marks it retryable", async () => {
    const { agora } = setup(() => new Response("oops", { status: 502 }));
    const err = (await agora.submit({ kind: "bug", message: "x" }).catch((e: unknown) => e)) as AgoraError;
    expect(err).toMatchObject({ code: "http_error", status: 502 });
    expect(err.retryable).toBe(true);
  });

  it("rejects non-JSON success bodies", async () => {
    const { agora } = setup(() => new Response("ok", { status: 201 }));
    await expect(agora.submit({ kind: "bug", message: "x" })).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("wraps fetch failures as network_error", async () => {
    const { agora } = setup(() => {
      throw new TypeError("Failed to fetch");
    });
    const err = (await agora.submit({ kind: "bug", message: "x" }).catch((e: unknown) => e)) as AgoraError;
    expect(err).toMatchObject({ code: "network_error", status: 0 });
    expect(err.retryable).toBe(true);
    expect((err as { cause?: unknown }).cause).toBeInstanceOf(TypeError);
  });

  it("times out", async () => {
    const { agora } = setup(
      (_url, init) =>
        new Promise<Response>((_, reject) => {
          init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
      { timeoutMs: 20 },
    );
    await expect(agora.submit({ kind: "bug", message: "x" })).rejects.toMatchObject({ code: "timeout" });
  });

  it("honors a caller AbortSignal", async () => {
    const { agora } = setup(
      (_url, init) =>
        new Promise<Response>((_, reject) => {
          init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );
    const controller = new AbortController();
    const pending = agora.submit({ kind: "bug", message: "x" }, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "aborted" });
  });
});

describe("threads", () => {
  async function withReceipt(handler: Handler) {
    const ctx = setup(async (url, init) => {
      if (url.includes("/feedback?") && init.method === "POST") {
        return json(201, { id: 42, token: TOKEN, status: "new", createdAt: 1_762_600_000_000 });
      }
      return handler(url, init);
    });
    await ctx.agora.submit({ kind: "bug", message: "The timer resets" });
    ctx.fetch.mockClear();
    return ctx;
  }

  it("getThread sends the stored token", async () => {
    const t = thread(42, { messages: [{ id: 1, author: "team", body: "Fixed", createdAt: 5 }] });
    const { agora, fetch } = await withReceipt(() => json(200, t));
    expect(await agora.getThread(42)).toEqual(t);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`${ENDPOINT}/api/v1/feedback/42?token=${TOKEN}`);
    expect(init!.method).toBe("GET");
    expect(Object.keys(headersOf(init!))).toEqual(["Accept"]);
  });

  it("getThread accepts an explicit token", async () => {
    const { agora, fetch } = setup(() => json(200, thread(7)));
    await agora.getThread(7, { token: "agt_explicit" });
    expect(fetch.mock.calls[0]![0]).toBe(`${ENDPOINT}/api/v1/feedback/7?token=agt_explicit`);
  });

  it("getThread without any token fails with no_token", async () => {
    const { agora, fetch } = setup(() => json(200, thread(7)));
    await expect(agora.getThread(7)).rejects.toMatchObject({ code: "no_token" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("getThread surfaces invalid_token", async () => {
    const { agora } = await withReceipt(() => apiError(401, "invalid_token"));
    await expect(agora.getThread(42)).rejects.toMatchObject({ code: "invalid_token", status: 401 });
  });

  it("reply posts the body and returns the message", async () => {
    const message = { id: 3, author: "user", body: "Still broken", createdAt: 9 };
    const { agora, fetch } = await withReceipt(() => json(201, { message }));
    expect(await agora.reply(42, "  Still broken ")).toEqual(message);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`${ENDPOINT}/api/v1/feedback/42/messages?token=${TOKEN}`);
    expect(init!.method).toBe("POST");
    expect(headersOf(init!)["X-Agora-Token"]).toBeUndefined();
    expect(JSON.parse(init!.body as string)).toEqual({ body: "Still broken" });
  });

  it("reply surfaces rate_limited", async () => {
    const { agora } = await withReceipt(() => apiError(429, "rate_limited", "Too many requests"));
    await expect(agora.reply(42, "again")).rejects.toMatchObject({ code: "rate_limited", status: 429 });
  });

  it("lists threads newest first with unread counts, and markSeen clears them", async () => {
    let n = 0;
    const threads: Record<number, AgoraThread> = {
      1: thread(1, { createdAt: 100, messages: [{ id: 1, author: "team", body: "a", createdAt: 150 }] }),
      2: thread(2, {
        createdAt: 200,
        messages: [
          { id: 1, author: "team", body: "a", createdAt: 210 },
          { id: 2, author: "user", body: "b", createdAt: 220 },
          { id: 3, author: "team", body: "c", createdAt: 230 },
        ],
      }),
    };
    const { agora } = setup((url, init) => {
      if (init.method === "POST") {
        n++;
        return json(201, { id: n, token: `agt_${n}`, status: "new", createdAt: n * 100 });
      }
      const id = Number(new URL(url).pathname.split("/").pop());
      return json(200, threads[id]);
    });
    await agora.submit({ kind: "bug", message: "one" });
    await agora.submit({ kind: "feature", message: "two" });

    const list = await agora.listMyThreads();
    expect(list.map((t) => [t.id, t.unreadCount])).toEqual([
      [2, 2],
      [1, 1],
    ]);
    expect((await agora.checkForReplies()).unread).toBe(3);

    await agora.markSeen(2);
    expect((await agora.checkForReplies()).unread).toBe(1);

    // A new team reply shows up as unread again.
    threads[2]!.messages.push({ id: 4, author: "team", body: "d", createdAt: 300 });
    expect((await agora.checkForReplies()).threads.find((t) => t.id === 2)!.unreadCount).toBe(1);

    await agora.markSeen(1, threads[1]);
    await agora.markSeen(2, threads[2]);
    expect((await agora.checkForReplies()).unread).toBe(0);
  });

  it("prunes deleted threads and tolerates partial failures", async () => {
    let n = 0;
    const { agora } = setup((url, init) => {
      if (init.method === "POST") {
        n++;
        return json(201, { id: n, token: `agt_${n}`, status: "new", createdAt: n });
      }
      const id = Number(new URL(url).pathname.split("/").pop());
      if (id === 1) return apiError(404, "not_found");
      if (id === 2) throw new TypeError("offline");
      return json(200, thread(id));
    });
    for (let i = 0; i < 3; i++) await agora.submit({ kind: "bug", message: `m${i}` });

    const list = await agora.listMyThreads();
    expect(list.map((t) => t.id)).toEqual([3]);
    expect((await agora.getReceipts()).map((r) => r.id)).toEqual([3, 2]);
  });

  it("throws when every thread fails for a transient reason", async () => {
    const { agora } = await withReceipt(() => {
      throw new TypeError("offline");
    });
    await expect(agora.listMyThreads()).rejects.toMatchObject({ code: "network_error" });
  });

  it("returns [] without a request when nothing is stored", async () => {
    const { agora, fetch } = setup(() => json(200, {}));
    expect(await agora.listMyThreads()).toEqual([]);
    expect(await agora.checkForReplies()).toEqual({ unread: 0, threads: [] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("forget and clear remove receipts", async () => {
    const { agora } = await withReceipt(() => json(200, thread(42)));
    await agora.forget(42);
    expect(await agora.getReceipts()).toEqual([]);
    await agora.clear();
    expect(await agora.getReceipts()).toEqual([]);
  });
});

describe("storage", () => {
  it("works with an async (AsyncStorage-like) store and survives a new client", async () => {
    const backing = new Map<string, string>();
    const asyncStore: AgoraStorage = {
      getItem: async (k) => backing.get(k) ?? null,
      setItem: async (k, v) => {
        backing.set(k, v);
      },
    };
    const first = setup(() => json(201, { id: 5, token: TOKEN, status: "new", createdAt: 1 }), { storage: asyncStore });
    await first.agora.submit({ kind: "question", message: "how?" });

    const second = setup(() => json(200, thread(5)), { storage: asyncStore });
    expect((await second.agora.getReceipts())[0]).toMatchObject({ id: 5, token: TOKEN, kind: "question", title: "how?" });
    await second.agora.getThread(5);
    expect(new URL(second.fetch.mock.calls[0]![0]).searchParams.get("token")).toBe(TOKEN);
  });

  it("respects a clear of another tab", async () => {
    const storage = memoryStorage();
    const a = setup(() => json(201, { id: 5, token: TOKEN, status: "new", createdAt: 1 }), { storage });
    await a.agora.submit({ kind: "bug", message: "x" });
    const b = setup(() => json(200, {}), { storage });
    expect(await b.agora.getReceipts()).toHaveLength(1);

    await a.agora.clear();
    await b.agora.markSeen(5, thread(5, { messages: [{ id: 1, author: "team", body: "Fixed", createdAt: 9 }] }));
    expect(await storage.getItem("agora:agp_01234567:receipts")).toBe("[]");
    expect(await b.agora.getReceipts()).toEqual([]);
  });

  it("keeps the receipts of two tabs", async () => {
    const storage = memoryStorage();
    const [a, b] = [1, 2].map((id) => setup(() => json(201, { id, token: TOKEN + id, status: "new", createdAt: id }), { storage }));
    // The two tabs read the empty storage first.
    await a!.agora.getReceipts();
    await b!.agora.getReceipts();
    await a!.agora.submit({ kind: "bug", message: "x" });
    await b!.agora.submit({ kind: "bug", message: "y" });
    const stored = JSON.parse((await storage.getItem("agora:agp_01234567:receipts"))!) as Array<{ id: number }>;
    expect(stored.map((r) => r.id)).toEqual([2, 1]);
  });

  it("keeps the new receipt if a slow first read ends after the submission", async () => {
    const storage = memoryStorage();
    let free = () => {};
    let reads = 0;
    const slow: AgoraStorage = {
      ...storage,
      getItem: async (key) => {
        const value = await storage.getItem(key);
        if (!reads++) await new Promise<void>((resolve) => (free = resolve));
        return value;
      },
    };
    const { agora } = setup(() => json(201, { id: 5, token: TOKEN, status: "new", createdAt: 1 }), { storage: slow });
    const first = agora.getReceipts();
    await agora.submit({ kind: "bug", message: "x" });
    free();
    await first;
    expect((await agora.getReceipts()).map((r) => r.id)).toEqual([5]);
  });

  it("ignores corrupt stored data", async () => {
    const storage = memoryStorage({ "agora:agp_01234567:receipts": "{not json" });
    const { agora } = setup(() => json(200, {}), { storage });
    expect(await agora.getReceipts()).toEqual([]);
  });

  it("uses a custom namespace", async () => {
    const storage = memoryStorage();
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json(201, { id: 1, token: TOKEN, status: "new", createdAt: 1 }));
    const agora = createAgora({ endpoint: ENDPOINT, apiKey: KEY, fetch, storage, namespace: "gym-tracker" });
    await agora.submit({ kind: "bug", message: "x" });
    expect(await storage.getItem("agora:gym-tracker:receipts")).toContain(TOKEN);
  });
});

describe("createAgora", () => {
  it("validates options", () => {
    expect(() => createAgora({ endpoint: ENDPOINT, apiKey: "" })).toThrow(/apiKey/);
    expect(() => createAgora({ endpoint: "abc.icp.net", apiKey: KEY, fetch: vi.fn() })).toThrow(/endpoint/);
  });
});
