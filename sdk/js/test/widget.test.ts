// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readColor } from "../src/color.js";
import { markAlpha } from "../src/edge.js";
import { memoryStorage } from "../src/index.js";
import { allLabels } from "../src/labels.js";
import { es } from "../src/locales/es.js";
import { describe as describeThing } from "../src/point.js";
import { mountAgoraWidget, parts, type AgoraWidget, type AgoraWidgetOptions } from "../src/widget.js";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const flush = () => new Promise((r) => setTimeout(r, 0));

/** The panel and the pill load later, so wait for them. */
async function mount(
  fetchImpl: (url: string, init?: RequestInit) => Promise<Response>,
  extra: Partial<AgoraWidgetOptions> = {},
  preload = true,
) {
  const fetch = vi.fn(fetchImpl);
  const onSubmitted = vi.fn();
  const onError = vi.fn();
  const widget = mountAgoraWidget({
    endpoint: "https://x.icp.net",
    apiKey: "agp_0123456789abcdef0123456789abcdef",
    fetch,
    storage: memoryStorage(),
    autoMetadata: false,
    userId: "u-1",
    onSubmitted,
    onError,
    ...extra,
  });
  mounted.push(widget);
  const host = [...document.querySelectorAll<HTMLElement>("[data-agora-widget]")].at(-1)!;
  const root = host.shadowRoot!;
  await vi.dynamicImportSettled();
  const launcher = root.querySelector(".launcher,.edge");
  if (preload) launcher?.dispatchEvent(new MouseEvent("pointerenter"));
  launcher?.dispatchEvent(new MouseEvent("pointerleave"));
  await vi.dynamicImportSettled();
  return { widget, fetch, onSubmitted, onError, root, host };
}

const mounted: { destroy(): void }[] = [];

/** happy-dom has no canvas, and gives a color as it was written. This one reads hex colors. */
beforeAll(() => {
  let fill = "";
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    get fillStyle() {
      return fill;
    },
    set fillStyle(color: string) {
      if (/^#(.{3}|.{6})$/.test(color)) fill = color;
    },
    fillRect() {},
    getImageData() {
      const hex = fill.length === 4 ? fill.replace(/[^#]/g, "$&$&") : fill;
      return { data: [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255) };
    },
  } as unknown as null);
});

afterEach(() => {
  for (const widget of mounted.splice(0)) widget.destroy();
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("mountAgoraWidget", () => {
  it("shows the edge mark by default, and the pill only on request", async () => {
    const edge = await mount(async () => json(201, {}));
    expect(edge.root.querySelector(".edge")!.getAttribute("aria-label")).toBe("Feedback");
    expect(edge.root.querySelector(".launcher")).toBeNull();
    expect(edge.root.querySelector(".done")!.textContent).toContain("The dot at this edge turns orange");
    const pill = await mount(async () => json(201, {}), { launcher: "pill" });
    expect(pill.root.querySelector(".launcher")!.textContent).toBe("Feedback");
    expect(pill.root.querySelector(".edge")).toBeNull();
    expect(pill.root.querySelector(".done")!.textContent).toContain("Feedback button");
  });

  it("opens, submits the selected kind and shows the success state", async () => {
    const { root, fetch, onSubmitted } = await mount(
      async () => json(201, { id: 1, token: "agt_x", status: "new", createdAt: 1 }),
      { launcher: "pill" },
    );
    const launcher = root.querySelector<HTMLButtonElement>(".launcher")!;
    const panel = root.querySelector<HTMLElement>(".panel")!;
    expect(panel.classList.contains("open")).toBe(false);
    expect(launcher.textContent).toBe("Feedback");
    launcher.click();
    expect(panel.classList.contains("open")).toBe(true);
    expect(launcher.getAttribute("aria-expanded")).toBe("true");
    expect(launcher.textContent).toBe("Close");

    root.querySelector<HTMLInputElement>('input[value="feature"]')!.checked = true;
    root.querySelector<HTMLTextAreaElement>("textarea")!.value = "Dark mode please";
    root.querySelector<HTMLInputElement>('input[type="email"]')!.value = "ana@example.com";
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await flush();
    await flush();

    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string)).toEqual({
      kind: "feature",
      message: "Dark mode please",
      email: "ana@example.com",
      userId: "u-1",
    });
    expect(onSubmitted).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
    expect(root.querySelector<HTMLElement>(".done")!.hidden).toBe(false);
  });

  it("shows a friendly message on rate limiting", async () => {
    const { root, onError } = await mount(async () => json(429, { error: { code: "rate_limited", message: "slow down" } }));
    root.querySelector<HTMLTextAreaElement>("textarea")!.value = "hello";
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await flush();
    await flush();
    expect(root.querySelector(".error")!.textContent).toMatch(/Too many/);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: "rate_limited" }));
  });

  it("keeps the text after a failed send and after a close, and clears it after a success", async () => {
    let status = 429;
    const { root, widget } = await mount(async () =>
      status === 429
        ? json(429, { error: { code: "rate_limited", message: "slow down" } })
        : json(201, { id: 2, token: "agt_y", createdAt: 1 }),
    );
    const textarea = root.querySelector<HTMLTextAreaElement>("textarea")!;
    const send = async () => {
      root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
      await flush();
      await flush();
    };
    widget.open();
    textarea.value = "hello";
    await send();
    widget.close();
    widget.open();
    expect(textarea.value).toBe("hello");
    expect(root.querySelector(".error")!.textContent).toMatch(/try again later/);
    status = 201;
    await send();
    expect(textarea.value).toBe("");
  });

  it("sends with Ctrl+Enter, one time", async () => {
    const { root, fetch } = await mount(async () => json(201, { id: 3, token: "agt_z", createdAt: 1 }));
    const textarea = root.querySelector<HTMLTextAreaElement>("textarea")!;
    textarea.value = "hi";
    for (let i = 0; i < 2; i++) {
      textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, bubbles: true }));
    }
    await flush();
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each(["project_archived", "origin_not_allowed", "invalid_key"])("hides the form on %s, and names the code in the console", async (code) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { root } = await mount(async () => json(403, { error: { code, message: "no" } }));
    root.querySelector<HTMLTextAreaElement>("textarea")!.value = "hello";
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await flush();
    await flush();
    expect(root.querySelector("form")!.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>(".na")!.hidden).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain(code);
    warn.mockRestore();
  });

  it("does not send a wrong email address, and says so in the language of the app", async () => {
    const { root, fetch } = await mount(async () => json(201, { id: 1, token: "agt_x", createdAt: 1 }), { labels: es });
    const mail = root.querySelector<HTMLInputElement>('input[type="email"]')!;
    root.querySelector<HTMLTextAreaElement>("textarea")!.value = "hello";
    root.querySelector<HTMLElement>(".addmail")!.click();
    const send = async (email: string) => {
      mail.value = email;
      root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
      await flush();
      await flush();
    };
    await send("ana");
    expect(fetch).not.toHaveBeenCalled();
    expect(root.querySelector(".error")!.textContent).toBe(es.errorEmail);
    expect(root.activeElement).toBe(mail);
    // The server takes it, and the check of a browser does not.
    await send("josé@example.com");
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string).email).toBe("josé@example.com");
  });

  it("does not show the English text of the server", async () => {
    const { root, onError } = await mount(async () => json(400, { error: { code: "bad_request", message: "too many keys" } }), { labels: es });
    root.querySelector<HTMLTextAreaElement>("textarea")!.value = "hola";
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await flush();
    await flush();
    expect(root.querySelector(".error")!.textContent).toBe(es.errorGeneric);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "too many keys" }));
  });

  it("has one entry point: a second mount replaces the first", async () => {
    document.body.innerHTML = "<button data-agora-open>Help</button>";
    const first = await mount(async () => json(201, {}));
    const second = await mount(async () => json(201, {}));
    expect(document.querySelectorAll("[data-agora-widget]")).toHaveLength(1);
    expect(second.host.isConnected).toBe(true);
    // The cleanup of the first one can come late.
    first.widget.destroy();
    expect(second.host.isConnected).toBe(true);
    document.querySelector<HTMLElement>("[data-agora-open]")!.click();
    expect(second.widget.state).toBe("compose");
    expect(first.widget.state).toBe("rest");
  });

  it("does not submit an empty message, clears its error on input, and can be destroyed", async () => {
    const { root, fetch, widget } = await mount(async () => json(201, {}));
    root.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await flush();
    expect(fetch).not.toHaveBeenCalled();
    expect(root.querySelector(".error")!.textContent).toBe("Write a message first.");
    root.querySelector("textarea")!.dispatchEvent(new Event("input", { bubbles: true }));
    expect(root.querySelector(".error")!.textContent).toBe("");
    widget.destroy();
    expect(document.querySelector("[data-agora-widget]")).toBeNull();
  });

  it.each([
    ["#0f6b4f", "#fff"],
    ["#6d5efc", "#fff"],
    ["#a78bfa", "#111"],
    ["#ffd60a", "#111"],
    ["#fff", "#111"],
    ["#000", "#fff"],
    ["#777", "#000"],
  ])("puts readable text on the accent %s", async (accentColor, text) => {
    const { host } = await mount(async () => json(201, {}), { accentColor });
    expect(host.style.getPropertyValue("--accent-fg")).toBe(text);
  });

  it("has no style that a strict CSP blocks", async () => {
    const { root } = await mount(async () => json(201, {}));
    expect(root.adoptedStyleSheets).toHaveLength(1);
    expect(root.adoptedStyleSheets[0]!.cssRules.length).toBeGreaterThan(0);
    expect(root.querySelector("style, [style]")).toBeNull();
  });

  it("still mounts in a browser without constructed style sheets", async () => {
    vi.stubGlobal(
      "CSSStyleSheet",
      class {
        constructor() {
          throw new TypeError("Illegal constructor");
        }
      },
    );
    const { root } = await mount(async () => json(201, {}), { launcher: "pill" });
    expect([...root.querySelectorAll("style")].map((el) => el.textContent).join("")).toContain(".launcher{");
  });

  it("applies the shape options and labels the icon launcher", async () => {
    const { host, root } = await mount(async () => json(201, {}), {
      launcher: "icon",
      radius: 6,
      panelRadius: 8,
      offset: { x: 12 },
      fontFamily: "Georgia",
    });
    const launcher = root.querySelector(".launcher")!;
    expect(launcher.getAttribute("aria-label")).toBe("Feedback");
    expect(launcher.textContent).toBe("");
    expect(host.style.getPropertyValue("--radius")).toBe("6px");
    expect(host.style.getPropertyValue("--panel-radius")).toBe("8px");
    expect(host.style.getPropertyValue("--x")).toBe("12px");
    expect(host.style.getPropertyValue("--y")).toBe("");
    expect(host.style.fontFamily).toBe("Georgia");
  });
});

/** A fake Agora with one team reply on thread 7. */
function threadServer(state: { fail?: boolean } = {}) {
  const thread = {
    id: 7,
    projectId: "p",
    kind: "bug",
    status: "inProgress",
    title: "Timer resets",
    message: "Timer resets",
    createdAt: 1,
    updatedAt: 2,
    messages: [{ id: 1, author: "team", body: "Fix <b>soon</b>", createdAt: 2 }],
  };
  return async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return json(200, thread);
    if (url.includes("/messages")) {
      if (state.fail) return json(429, { error: { code: "rate_limited", message: "slow down" } });
      return json(201, { message: { id: 2, author: "user", body: "ok", createdAt: 3 } });
    }
    return json(201, { id: 7, token: "agt_t", createdAt: 1 });
  };
}

async function settle() {
  for (let i = 0; i < 10; i++) await flush();
}

async function submit(root: ShadowRoot) {
  root.querySelector<HTMLTextAreaElement>("textarea")!.value = "Timer resets";
  root.querySelector(".compose")!.dispatchEvent(new Event("submit", { cancelable: true }));
  await settle();
}

describe("messages", () => {
  it("shows the Messages tab only after the device has a thread", async () => {
    const { root } = await mount(threadServer());
    await settle();
    expect(root.querySelector<HTMLElement>(".tabs")!.hidden).toBe(true);
    await submit(root);
    expect(root.querySelector<HTMLElement>(".tabs")!.hidden).toBe(false);
  });

  it("lists threads, opens one and marks its reply as seen", async () => {
    const { root, widget } = await mount(threadServer(), { teamName: "Gym team" });
    await submit(root);
    widget.open("messages");
    await settle();
    const row = root.querySelector<HTMLButtonElement>(".row")!;
    expect(row.textContent).toContain("Timer resets");
    expect(row.textContent).toContain("In progress");
    expect(row.querySelector(".dot")).not.toBeNull();
    row.click();
    await settle();
    const team = root.querySelector(".bub.team")!;
    expect(team.textContent).toBe("Gym teamFix <b>soon</b>");
    expect(root.querySelector(".newm")).not.toBeNull();
    expect((await widget.client.getReceipts())[0]!.lastSeenAt).toBe(2);
    root.querySelector<HTMLButtonElement>(".back")!.click();
    await settle();
    expect(root.querySelector(".row .dot")).toBeNull();
  });

  it("opens one thread from the sent screen", async () => {
    const { root, widget } = await mount(threadServer());
    widget.open();
    await submit(root);
    root.querySelector<HTMLButtonElement>(".show")!.click();
    await settle();
    expect(root.querySelector(".head b")!.textContent).toBe("Timer resets");
  });

  it("puts the text of a failed reply back in the field", async () => {
    const state = { fail: true };
    const { root, widget } = await mount(threadServer(state));
    await submit(root);
    widget.open({ threadId: 7 });
    await settle();
    const field = root.querySelector<HTMLTextAreaElement>(".reply textarea")!;
    const send = async () => {
      root.querySelector(".reply")!.dispatchEvent(new Event("submit", { cancelable: true }));
      expect(root.querySelector(".bub.sending")).not.toBeNull();
      await settle();
    };
    field.value = "ok";
    await send();
    expect(field.value).toBe("ok");
    expect(root.querySelector(".bub.sending")).toBeNull();
    expect(root.querySelector(".thread .error")!.textContent).toMatch(/try again later/);
    state.fail = false;
    await send();
    expect(field.value).toBe("");
    expect(root.querySelectorAll(".bub.user")).toHaveLength(2);
  });

  it("shows the error of a failed reply when its thread opens again", async () => {
    const { root, widget } = await mount(threadServer({ fail: true }));
    await submit(root);
    widget.open({ threadId: 7 });
    await settle();
    root.querySelector<HTMLTextAreaElement>(".reply textarea")!.value = "ok";
    root.querySelector(".reply")!.dispatchEvent(new Event("submit", { cancelable: true }));
    widget.open("new");
    await settle();
    widget.open({ threadId: 7 });
    await settle();
    expect(root.querySelector(".thread .error")!.textContent).toMatch(/try again later/);
    expect(root.querySelector<HTMLTextAreaElement>(".reply textarea")!.value).toBe("ok");
  });

  it("has no Messages tab when replies are off", async () => {
    const { root, widget } = await mount(threadServer(), { replies: false });
    await submit(root);
    widget.open("messages");
    expect(root.querySelector<HTMLElement>(".tabs")!.hidden).toBe(true);
    expect(root.querySelector(".show")).toBeNull();
    expect(root.querySelector<HTMLElement>(".view.list")!.hidden).toBe(true);
  });
});

describe("replies", () => {
  /** A device with one stored thread (id 7) and a fake Agora with team replies on it. */
  function device(replyCount = 1) {
    const messages = Array.from({ length: replyCount }, (_, i) => ({ id: i + 1, author: "team", body: `Reply ${i + 1}`, createdAt: i + 2 }));
    const storage = memoryStorage({
      "agora:app:receipts": JSON.stringify([{ id: 7, token: "agt_t", kind: "bug", title: "T", createdAt: 1, lastSeenAt: 0 }]),
    });
    const server = async () =>
      json(200, { id: 7, projectId: "p", kind: "bug", status: "new", title: "T", message: "m", createdAt: 1, updatedAt: 1, messages });
    return { messages, options: { storage, launcher: "pill" as const, namespace: "app" }, server };
  }
  const card = (root: ShadowRoot) => root.querySelector(".peek")!;

  it.each([
    [2, "2"],
    [10, "9+"],
  ])("shows %i unread replies on the button as %s", async (count, text) => {
    const { server, options } = device(count);
    const onUnreadChange = vi.fn();
    const { widget, root } = await mount(server, { ...options, onUnreadChange });
    expect(await widget.refresh()).toBe(count);
    expect(widget.unreadCount).toBe(count);
    expect(onUnreadChange).toHaveBeenCalledExactlyOnceWith(count);
    expect(root.querySelector(".launcher .bdg")!.textContent).toBe(text);
    widget.open({ threadId: 7 });
    await settle();
    expect(widget.unreadCount).toBe(0);
    widget.close();
    expect(root.querySelector(".launcher .bdg")).toBeNull();
  });

  it("checks 600 ms after mount, then not more than one time each interval", async () => {
    vi.useFakeTimers();
    const { server, options } = device();
    const { fetch } = await mount(server, { ...options, replyCheckIntervalMs: 60_000 });
    const visible = () => document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(599);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    visible();
    await vi.advanceTimersByTimeAsync(59_000);
    visible();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    visible();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps the time of the check for the next page, but not while a reply waits", async () => {
    vi.useFakeTimers();
    const { server, options, messages } = device(0);
    let page: Awaited<ReturnType<typeof mount>> | undefined;
    const load = async () => {
      page?.widget.destroy();
      page = await mount(server, options);
      await vi.advanceTimersByTimeAsync(600);
      return page;
    };
    expect((await load()).fetch).toHaveBeenCalledTimes(1);
    const reload = await load();
    expect(reload.fetch).not.toHaveBeenCalled();
    reload.widget.open();
    await vi.advanceTimersByTimeAsync(0);
    expect(reload.fetch).toHaveBeenCalledTimes(1);
    messages.push({ id: 1, author: "team", body: "Reply", createdAt: 2 });
    await reload.widget.refresh();
    expect((await load()).widget.unreadCount).toBe(1);
    messages.pop();
    expect((await load()).fetch).toHaveBeenCalledTimes(1);
    expect((await load()).fetch).not.toHaveBeenCalled();
    page!.widget.destroy();
    await vi.advanceTimersByTimeAsync(300_000);
    expect((await load()).fetch).toHaveBeenCalledTimes(1);
  });

  it("checks again on the next page if a thread failed", async () => {
    vi.useFakeTimers();
    const { server, options } = device(0);
    const receipts = [7, 8].map((id) => ({ id, token: "agt_t", kind: "bug", title: "T", createdAt: id, lastSeenAt: 0 }));
    const storage = memoryStorage({ "agora:app:receipts": JSON.stringify(receipts) });
    const partly = async (url: string) => (url.includes("/8?") ? json(503, {}) : server());
    for (let i = 0; i < 2; i++) {
      const { fetch, widget } = await mount(partly, { ...options, storage });
      await vi.advanceTimersByTimeAsync(600);
      expect(fetch).toHaveBeenCalledTimes(2);
      widget.destroy();
    }
  });

  it("does not check a device without a thread, or with replies off", async () => {
    vi.useFakeTimers();
    const { server, options } = device();
    const empty = await mount(server);
    const off = await mount(server, { ...options, replies: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(empty.fetch).not.toHaveBeenCalled();
    expect(off.fetch).not.toHaveBeenCalled();
  });

  it("shows the preview one time for each reply", async () => {
    const { server, options, messages } = device();
    const first = await mount(server, options);
    await first.widget.refresh();
    expect(card(first.root).classList.contains("open")).toBe(true);
    expect(card(first.root).textContent).toContain("Reply 1");

    const reload = await mount(server, options);
    await reload.widget.refresh();
    expect(card(reload.root).classList.contains("open")).toBe(false);

    messages.push({ id: 2, author: "team", body: "Reply 2", createdAt: 3 });
    await reload.widget.refresh();
    expect(card(reload.root).textContent).toContain("Reply 2");
  });

  it("hides the preview after 8 seconds without focus, and opens its thread on a click", async () => {
    vi.useFakeTimers();
    const { server, options } = device();
    const { root } = await mount(server, options);
    await vi.advanceTimersByTimeAsync(600);
    root.querySelector<HTMLButtonElement>(".go")!.focus();
    await vi.advanceTimersByTimeAsync(9000);
    expect(card(root).classList.contains("open")).toBe(true);
    root.querySelector<HTMLButtonElement>(".go")!.blur();
    await vi.advanceTimersByTimeAsync(8000);
    expect(card(root).classList.contains("open")).toBe(false);
    root.querySelector<HTMLButtonElement>(".go")!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(root.querySelector<HTMLElement>(".view.thread")!.hidden).toBe(false);
  });
});

/** A device with one stored thread, and a team reply on it that is new. */
function reply(): { server: () => Promise<Response>; options: Partial<AgoraWidgetOptions>; messages: object[] } {
  const messages: object[] = [{ id: 1, author: "team", body: "The fix is in the next version.", createdAt: 2 }];
  const storage = memoryStorage({
    "agora:app:receipts": JSON.stringify([{ id: 7, token: "agt_t", kind: "bug", title: "T", createdAt: 1, lastSeenAt: 0 }]),
  });
  return {
    messages,
    options: { storage, namespace: "app", launcher: "edge", teamName: "Acme" },
    server: async () =>
      json(200, { id: 7, projectId: "p", kind: "bug", status: "new", title: "T", message: "m", createdAt: 1, updatedAt: 1, messages }),
  };
}

describe("edge mark", () => {
  const mountEdge = async (extra: Partial<AgoraWidgetOptions> = {}, server: () => Promise<Response> = async () => json(201, {})) => {
    const mounted = await mount(server, { launcher: "edge", ...extra });
    return { ...mounted, edge: mounted.root.querySelector<HTMLButtonElement>(".edge")!, panel: mounted.root.querySelector(".panel")! };
  };

  it("is a button that opens the panel, and gets the focus back", async () => {
    const { root, edge, panel } = await mountEdge();
    expect(edge.getAttribute("aria-label")).toBe("Feedback");
    expect(root.querySelector(".launcher")).toBeNull();
    edge.click();
    expect(panel.classList.contains("open")).toBe(true);
    const field = root.querySelector("textarea")!;
    expect(root.activeElement).toBe(field);
    field.value = "a draft";
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    expect(panel.classList.contains("open")).toBe(false);
    expect(root.activeElement).toBe(edge);
    edge.click();
    expect(field.value).toBe("a draft");
  });

  // The page colors of docs/DOT.md: text, page.
  it.each([
    ["#2a2420", "#fbf7f1", 0.52],
    ["#f5eee6", "#1a1518", 0.5],
    ["#111", "#f1f2f0", 0.5],
    ["#f2f2ef", "#101110", 0.5],
    ["#23201b", "#f8f7f4", 0.52],
    ["#ece8dd", "#15140f", 0.5],
    ["#16161a", "#f6f6f7", 0.5],
    ["#ededf0", "#0e0e10", 0.5],
  ])("shows the half dot in %s on %s with an opacity of %f", (ink, page, alpha) => {
    expect(markAlpha(readColor(ink)!, readColor(page)!)).toBe(alpha);
  });

  it("keeps the place in its limits, and takes the left edge", async () => {
    expect((await mountEdge({ at: 10 })).host.style.getPropertyValue("--at")).toBe("40%");
    expect((await mountEdge({ at: 90, edge: "left" })).edge.classList.contains("left")).toBe(true);
    expect((await mountEdge({ position: "bottom-left" })).edge.classList.contains("left")).toBe(true);
  });

  it.each([
    ["color:#ededf0", 237],
    // The text color is on inner elements only.
    ["color:#000", 255],
  ])("shows on the dark wrapper of an app with %s", async (style, ink) => {
    document.body.innerHTML = `<div id="root" style="background-color:#0e0e10;${style}"><p>Text</p></div>`;
    Object.defineProperty(document.getElementById("root")!, "offsetHeight", { value: 900 });
    document.elementsFromPoint = () => [document.querySelector("p")!, document.getElementById("root")!, document.body];
    const { host } = await mountEdge();
    delete (document as Partial<Document>).elementsFromPoint;
    expect(host.style.getPropertyValue("--page")).toBe("rgba(14,14,16,1)");
    expect(host.style.getPropertyValue("--mark")).toContain(`rgba(${ink},`);
  });

  it("does not take the colors of a section that can scroll away", async () => {
    document.body.innerHTML = '<section style="background-color:#0e0e10;color:#fff"></section>';
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(3000);
    Object.defineProperty(document.querySelector("section")!, "offsetHeight", { value: 900 });
    document.elementsFromPoint = () => [document.querySelector("section")!, document.body];
    const { host } = await mountEdge();
    delete (document as Partial<Document>).elementsFromPoint;
    vi.mocked(Object.getOwnPropertyDescriptor(document.documentElement, "scrollHeight")!.get!).mockRestore();
    expect(host.style.getPropertyValue("--page")).toBe("rgba(255,255,255,1)");
  });

  it("goes away while the person writes in the app, not for a checkbox", async () => {
    document.body.innerHTML = '<input id="text"><input id="box" type="checkbox">';
    const { edge } = await mountEdge();
    document.getElementById("text")!.focus();
    await flush();
    expect(edge.classList.contains("away")).toBe(true);
    document.getElementById("box")!.focus();
    await flush();
    expect(edge.classList.contains("away")).toBe(false);
  });

  it.each([
    ["setHidden(true)", {}],
    ["the option `hidden`", { hidden: true }],
  ])("stays hidden after %s, also for a new reply, and shows the reply later", async (_, extra) => {
    const { server, options } = reply();
    document.body.innerHTML = "<button data-agora-open>Help</button>";
    const onUnreadChange = vi.fn();
    const { widget, edge, root } = await mountEdge({ ...options, ...extra, onUnreadChange }, server);
    if (!("hidden" in extra)) widget.setHidden(true);
    await widget.refresh();
    expect(edge.hidden).toBe(true);
    expect(root.querySelector(".tab.open")).toBeNull();
    expect(widget.state).toBe("hidden");
    expect(onUnreadChange).toHaveBeenCalledWith(1);
    expect(document.querySelector("[data-agora-open]")!.getAttribute("data-agora-unread")).toBe("1");

    widget.setHidden(false);
    expect(edge.hidden).toBe(false);
    expect(edge.classList.contains("unread")).toBe(true);
    expect(edge.getAttribute("aria-label")).toBe("Feedback, 1 new reply");
    await vi.waitFor(() => expect(root.querySelector(".tab.open")!.textContent).toContain("Acme replied"));
  });

  it("stays hidden if the app hides it while the reply is on the way to the screen", async () => {
    const { server, options } = reply();
    const storage = options.storage!;
    const { widget, edge, root } = await mountEdge(
      {
        ...options,
        storage: {
          ...storage,
          getItem: (key) => {
            if (key.endsWith(":peek")) widget.setHidden(true);
            return storage.getItem(key);
          },
        },
      },
      server,
    );
    await widget.refresh();
    expect(edge.hidden).toBe(true);
    expect(root.querySelector(".tab.open")).toBeNull();
  });

  it("opens the thread with the new reply", async () => {
    const { server, options } = reply();
    const { widget, edge, root } = await mountEdge(options, server);
    await widget.refresh();
    edge.click();
    await settle();
    expect(root.querySelector<HTMLElement>(".view.thread")!.hidden).toBe(false);
    expect(edge.classList.contains("unread")).toBe(false);
  });
});

describe("theme", () => {
  const themeOf = async (extra: Partial<AgoraWidgetOptions> = {}) => (await mount(async () => json(201, {}), extra)).host;
  const wrapper = () => {
    document.body.innerHTML = '<div id="root" style="background-color:#0e0e10;color:#ededf0"></div><dialog></dialog>';
    const el = document.getElementById("root")!;
    Object.defineProperty(el, "offsetHeight", { value: 900 });
    document.elementsFromPoint = () => (document.querySelector("dialog")!.open ? [document.querySelector("dialog")!] : [el, document.body, document.documentElement]);
    return el;
  };
  afterEach(() => {
    document.body.removeAttribute("style");
    document.documentElement.removeAttribute("style");
    delete (document as Partial<Document>).elementsFromPoint;
  });

  it.each(["edge", "pill"] as const)("follows the page and not the system with `auto`: %s", async (launcher) => {
    // The system is dark.
    const real = window.matchMedia.bind(window);
    vi.stubGlobal("matchMedia", (query: string) => (/scheme:dark/.test(query) ? Object.assign(new EventTarget(), { matches: true }) : real(query)));
    document.body.style.cssText = "background-color:#fff;color:#111";
    const host = await themeOf({ launcher });
    expect(host.dataset.theme).toBe("light");
    // A theme of the page, on `<html>` or on `<body>`.
    document.body.style.cssText = "background-color:#0e0e10;color:#eee";
    await vi.waitFor(() => expect(host.dataset.theme).toBe("dark"));
  });

  it("keeps the theme that the app gives", async () => {
    document.body.style.cssText = "background-color:#0e0e10;color:#eee";
    expect((await themeOf({ theme: "light" })).dataset.theme).toBe("light");
  });

  it("reads a light text on a page with no color as a dark page", async () => {
    document.body.style.color = "#eee";
    expect((await themeOf()).dataset.theme).toBe("dark");
  });

  it("does not take the color of an almost transparent background", async () => {
    document.body.style.cssText = "background-color:rgba(0, 0, 0, 0.03);color:#111";
    const host = await themeOf();
    expect(host.dataset.theme).toBe("light");
    expect(host.style.getPropertyValue("--page")).toBe("rgba(255,255,255,1)");
  });

  it("knows the dark wrapper of the app also behind a dialog, and reads it again at each open", async () => {
    const root = wrapper();
    const { host, widget } = await mount(async () => json(201, {}));
    expect(host.dataset.theme).toBe("dark");
    document.querySelector("dialog")!.open = true;
    widget.open();
    expect(host.dataset.theme).toBe("dark");
    widget.close();
    document.querySelector("dialog")!.open = false;
    root.style.cssText = "background-color:#fff;color:#111";
    widget.open();
    expect(host.dataset.theme).toBe("light");
  });
});

describe("a modal dialog of the page", () => {
  // happy-dom does not know `:modal`.
  const stubModal = () => {
    const all = document.querySelectorAll.bind(document);
    document.querySelectorAll = (selector: string) => all(selector === "dialog:modal" ? "dialog[open]" : selector);
  };
  afterEach(() => void delete (document as Partial<Document>).querySelectorAll);

  it("has the widget while the panel is open", async () => {
    vi.useFakeTimers();
    stubModal();
    document.body.innerHTML = '<dialog open><button id="inside">Help</button></dialog>';
    const dialog = document.querySelector("dialog")!;
    const inside = document.getElementById("inside")!;
    const { host, root, widget } = await mount(async () => json(201, {}), { intro: false });
    expect(host.parentNode).toBe(document.body);
    inside.focus();
    widget.open();
    expect(host.parentNode).toBe(dialog);
    expect(host.popover).toBe("manual");
    expect(root.activeElement).toBe(root.querySelector("textarea"));
    root.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    expect(widget.state).toBe("rest");
    expect(document.activeElement).toBe(inside);
    await vi.advanceTimersByTimeAsync(300);
    expect(host.parentNode).toBe(document.body);
    expect(host.popover).toBeNull();
    expect(dialog.open).toBe(true);
  });

  it("gives the widget back when it goes away", async () => {
    // happy-dom keeps the callback of an observer in a WeakRef, and the garbage collection drops it.
    vi.stubGlobal("WeakRef", class { constructor(private target: object) {} deref = () => this.target; });
    stubModal();
    document.body.innerHTML = "<dialog open></dialog>";
    const { host, widget } = await mount(async () => json(201, {}));
    widget.open();
    document.querySelector("dialog")!.remove();
    await settle();
    expect(host.parentNode).toBe(document.body);
    expect(widget.state).toBe("compose");
  });
});

describe("on-screen keyboard", () => {
  /** A phone of 393 by 852. `set` changes the visual viewport, as the keyboard and a pinch do. */
  async function phone() {
    const vv = Object.assign(new EventTarget(), { height: 852, offsetTop: 0, scale: 1 });
    for (const [name, value] of Object.entries({ innerWidth: 393, innerHeight: 852, visualViewport: vv })) vi.stubGlobal(name, value);
    const { root, widget } = await mount(async () => json(201, {}));
    widget.open();
    const panel = root.querySelector<HTMLElement>(".panel")!;
    let fixedBottom = 852;
    root.querySelector(".scrim")!.getBoundingClientRect = () => new DOMRect(0, 0, 393, fixedBottom);
    return {
      root,
      widget,
      panel,
      /** The height below the sheet, and the bottom of the sheet. */
      set(to: Partial<{ height: number; offsetTop: number; scale: number }>, bottom = 852) {
        fixedBottom = bottom;
        Object.assign(vv, to).dispatchEvent(new Event("resize"));
        return ["--below", "--kb"].map((name) => panel.style.getPropertyValue(name));
      },
    };
  }

  it("fills the space below the sheet only while the keyboard is open", async () => {
    const { set } = await phone();
    expect(set({})).toEqual(["0px", "0px"]);
    expect(set({ height: 352, offsetTop: 61 })).toEqual(["500px", "439px"]);
    // The bars of the browser are not a keyboard.
    expect(set({ height: 800, offsetTop: 0 })).toEqual(["0px", "0px"]);
  });

  it("knows the keyboard when iOS puts fixed elements above it", async () => {
    const { set } = await phone();
    expect(set({ height: 352, offsetTop: 61 }, 413)).toEqual(["500px", "0px"]);
  });

  it("does not take a pinch zoom for a keyboard", async () => {
    const { set } = await phone();
    expect(set({ height: 426, scale: 2 })).toEqual(["0px", "0px"]);
    expect(set({ height: 176, scale: 2 })[0]).toBe("500px");
  });

  it("shows the field with the focus when the keyboard opens, one time", async () => {
    const { root, set } = await phone();
    const scroll = vi.fn();
    root.querySelector("textarea")!.scrollIntoView = scroll;
    set({ height: 352 });
    set({ offsetTop: 61 });
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("forgets the keyboard after the sheet is closed", async () => {
    const { panel, set, widget } = await phone();
    set({ height: 352 });
    panel.dispatchEvent(new Event("transitionend"));
    expect(panel.style.getPropertyValue("--below")).toBe("500px");
    widget.close();
    panel.dispatchEvent(new Event("transitionend"));
    expect(panel.style.getPropertyValue("--below")).toBe("0px");
  });
});

describe("point step", () => {
  const page = `<div data-agora-region="Workout">
    <button id="log"><b>Log set</b></button>
    <label id="noteLabel">Note <textarea id="note" placeholder="Secret hint">My knee hurts</textarea></label>
    <p id="text">Anna, 84 kg</p>
    <div contenteditable="true" aria-label="Diary"><a id="typed" href="#">my secret link</a></div>
    <section data-agora-region="Bench press"><div id="timer" data-agora-label="Rest timer"><span>1:12</span><button id="skip">Skip</button></div></section>
    <button id="named" data-agora-label="Contact button">Emma</button>
  </div>`;
  const el = (id: string) => document.getElementById(id)!;
  const words = {
    kindsOf: { button: "button", link: "link", tab: "tab", field: "field", text: "Text", heading: "Heading", picture: "Picture", row: "Row" },
    named: "“{name}” {kind}",
  };
  const name = (id: string, labelsOnly = false) => describeThing(el(id), words, labelsOnly)?.target;

  it("names a control by its label, and content only by its kind", () => {
    document.body.innerHTML = page;
    expect(name("log")).toEqual({ about: "“Log set” button", aboutIn: "Workout" });
    expect(name("text")).toEqual({ about: "Text", aboutIn: "Workout" });
    expect(name("skip")).toEqual({ about: "“Skip” button", aboutIn: "Bench press" });
  });

  it("gives the label of a field, never its value or its placeholder", () => {
    document.body.innerHTML = page;
    expect(name("note")).toEqual({ about: "“Note” field", aboutIn: "Workout" });
    expect(name("noteLabel")).toEqual({ about: "“Note” field", aboutIn: "Workout" });
    expect(name("typed")!.about).toBe("“Diary” field");
  });

  it("prefers data-agora-label, and reads nothing else with `labels`", () => {
    document.body.innerHTML = page;
    expect(name("named")!.about).toBe("Contact button");
    expect(name("timer")).toEqual({ about: "Rest timer", aboutIn: "Bench press" });
    expect(name("skip", true)!.about).toBe("Rest timer");
    expect(name("log", true)!.about).toBe("Button");
  });

  it("picks a thing of the host without a press on it, and sends exactly the list that it shows", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = page;
    const pressed = vi.fn();
    for (const type of ["pointerdown", "mousedown", "click"]) el("log").addEventListener(type, pressed);
    const { root, widget, fetch } = await mount(async () => json(201, { id: 1, token: "agt_x", createdAt: 1 }), {
      launcher: "edge",
      autoMetadata: true,
      userId: undefined,
      defaultMetadata: { appVersion: "1.2", url: null },
    });
    const panel = root.querySelector(".panel")!;
    widget.open();
    root.querySelector<HTMLTextAreaElement>("textarea")!.value = "It does nothing";
    widget.point();
    expect(panel.classList.contains("open")).toBe(false);
    for (const type of ["pointerdown", "mousedown", "click"]) {
      el("log").firstElementChild!.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true }));
    }
    expect(pressed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(420);
    expect(panel.classList.contains("open")).toBe(true);
    expect(root.querySelector(".item span")!.textContent).toBe("“Log set” button");

    const list = [...root.querySelectorAll("dt")].map((dt) => [dt.textContent, dt.nextElementSibling!.textContent]);
    root.querySelector(".compose")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    const sent = JSON.parse(fetch.mock.calls[0]![1]!.body as string);
    expect(sent.message).toBe("It does nothing");
    expect(sent.metadata).toMatchObject({ about: "“Log set” button", aboutIn: "Workout", screen: "Workout", appVersion: "1.2", display: "browser" });
    expect(sent.metadata).not.toHaveProperty("url");
    expect(Object.fromEntries(list)).toEqual(sent.metadata);
    expect(root.querySelector(".item")!.classList.contains("set")).toBe(false);
    // The step is over: the button works again.
    el("log").click();
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it("goes back to the form with Escape, and removes a pick", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = page;
    const { root, widget } = await mount(async () => json(201, {}), { launcher: "edge" });
    widget.point();
    el("skip").focus();
    el("skip").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(420);
    const item = root.querySelector(".item")!;
    expect(item.classList.contains("set")).toBe(true);
    root.querySelector<HTMLButtonElement>(".remove")!.click();
    expect(item.textContent).toBe("This screen: Workout");
    widget.point();
    el("skip").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(root.querySelector(".panel")!.classList.contains("open")).toBe(true);
    expect(root.querySelector(".bar")!.classList.contains("open")).toBe(false);
  });

  it("has no point step with `point: false`", async () => {
    const { root, widget } = await mount(async () => json(201, {}), { point: false });
    widget.point();
    expect(root.querySelector(".about")).toBeNull();
    expect(root.querySelector(".bar")!.classList.contains("open")).toBe(false);
  });
});

describe("loading of the panel", () => {
  const edge = { launcher: "edge" as const };

  it("asks for nothing at mount, and opens when the code is there", async () => {
    const { root, widget } = await mount(async () => json(201, {}), edge, false);
    expect(root.querySelector(".panel")).toBeNull();
    widget.open();
    expect(widget.state).toBe("rest");
    await vi.dynamicImportSettled();
    expect(root.querySelector(".panel")!.classList.contains("open")).toBe(true);
    expect(widget.state).toBe("compose");
  });

  it("does not show the first meeting after a press on the mark", async () => {
    const { root, widget } = await mount(async () => json(201, {}), { ...edge, intro: "manual" }, false);
    root.querySelector<HTMLButtonElement>(".edge")!.click();
    await vi.dynamicImportSettled();
    widget.close();
    widget.introduce();
    expect(widget.state).toBe("rest");
  });

  it("does not open after Escape", async () => {
    const { widget } = await mount(async () => json(201, {}), edge, false);
    widget.open();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await vi.dynamicImportSettled();
    expect(widget.state).toBe("rest");
  });

  it("does not open after a close or a destroy", async () => {
    const closed = await mount(async () => json(201, {}), edge, false);
    closed.widget.open();
    closed.widget.close();
    const gone = await mount(async () => json(201, {}), edge, false);
    gone.widget.open();
    gone.widget.destroy();
    await vi.dynamicImportSettled();
    expect(closed.widget.state).toBe("rest");
    expect(closed.root.querySelector(".panel.open")).toBeNull();
    expect(gone.root.querySelector(".panel.open")).toBeNull();
  });
});

describe("first meeting, reply note, menu and slot", () => {
  const edgeOf = (root: ShadowRoot) => root.querySelector<HTMLButtonElement>(".edge")!;
  const tabOf = (root: ShadowRoot) => root.querySelector<HTMLButtonElement>(".tab")!;
  const isTab = (root: ShadowRoot) => tabOf(root).classList.contains("open");
  const isPanel = (root: ShadowRoot) => root.querySelector(".panel")!.classList.contains("open");
  const key = (init: KeyboardEventInit, target: EventTarget = document.body) =>
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, composed: true, ...init }));
  const shortcut = { code: "KeyF", key: "Ï", altKey: true, shiftKey: true };
  const mountEdge = async (extra: Partial<AgoraWidgetOptions> = {}) => await mount(async () => json(201, { id: 1, token: "agt_x", createdAt: 1 }), { launcher: "edge", ...extra });

  it("shows the first meeting one time on each device", async () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const states: string[] = [];
    const first = await mountEdge({ storage, onStateChange: (s) => states.push(s) });
    await vi.advanceTimersByTimeAsync(1199);
    expect(isTab(first.root)).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(isTab(first.root)).toBe(true);
    expect(tabOf(first.root).textContent).toBe("Problem or idea?");
    await vi.advanceTimersByTimeAsync(5200);
    expect(isTab(first.root)).toBe(false);
    expect(states).toEqual(["intro", "rest"]);
    const second = await mountEdge({ storage });
    second.widget.introduce();
    await vi.advanceTimersByTimeAsync(2000);
    expect(isTab(second.root)).toBe(false);
  });

  it("waits for introduce() with `manual`, and goes away with a press in the app", async () => {
    vi.useFakeTimers();
    const { root, widget } = await mountEdge({ intro: "manual" });
    await vi.advanceTimersByTimeAsync(3000);
    expect(isTab(root)).toBe(false);
    widget.introduce();
    expect(isTab(root)).toBe(true);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    expect(isTab(root)).toBe(false);
  });

  it("shows a new reply one time, and opens its thread", async () => {
    const { server, options } = reply();
    const first = await mount(server, options);
    await first.widget.refresh();
    expect(first.widget.state).toBe("reply");
    expect(tabOf(first.root).textContent).toBe("Acme repliedThe fix is in the next version.");
    const second = await mount(server, options);
    await second.widget.refresh();
    expect(isTab(second.root)).toBe(false);
    expect(edgeOf(second.root).classList.contains("unread")).toBe(true);
  });

  it("opens the thread from the note of its reply", async () => {
    const { server, options } = reply();
    const { root, widget } = await mount(server, options);
    await widget.refresh();
    tabOf(root).click();
    await settle();
    expect(widget.state).toBe("thread");
  });

  it("opens and closes with the shortcut, but not in a text field", async () => {
    document.body.innerHTML = '<input id="field">';
    const { root } = await mountEdge();
    const field = document.getElementById("field")!;
    field.focus();
    key(shortcut, field);
    expect(isPanel(root)).toBe(false);
    field.blur();
    key(shortcut);
    expect(isPanel(root)).toBe(true);
    key(shortcut, root.activeElement!);
    expect(isPanel(root)).toBe(false);
    // An autofill sends an event with no key.
    document.body.dispatchEvent(new Event("keydown", { bubbles: true }));
    const off = await mountEdge({ shortcut: false });
    key(shortcut);
    expect(isPanel(off.root)).toBe(false);
  });

  it("hides from the menu, remembers it, and a new reply shows it again", async () => {
    const { server, options, messages } = reply();
    const [message] = messages.splice(0);
    const { root, widget } = await mount(server, options);
    edgeOf(root).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    const menu = root.querySelector<HTMLElement>(".menu")!;
    expect(menu.hidden).toBe(false);
    key({ key: "Escape", code: "Escape" });
    expect(menu.hidden).toBe(true);
    expect(isPanel(root)).toBe(true);
    root.querySelector<HTMLButtonElement>(".more")!.click();
    menu.querySelector("button")!.click();
    expect(widget.state).toBe("hidden");
    expect(edgeOf(root).hidden).toBe(true);
    expect(root.querySelector(".toast")!.classList.contains("open")).toBe(true);
    await flush();
    const reload = await mount(server, options);
    expect(edgeOf(reload.root).hidden).toBe(true);
    expect(reload.widget.state).toBe("hidden");
    messages.push(message!);
    await reload.widget.refresh();
    expect(edgeOf(reload.root).hidden).toBe(false);
  });

  it("stays hidden after a reload if the person knew the reply", async () => {
    const { server, options } = reply();
    const { root, widget } = await mount(server, options);
    await widget.refresh();
    widget.open("new");
    root.querySelector<HTMLButtonElement>(".more")!.click();
    root.querySelector<HTMLButtonElement>(".menu button")!.click();
    await flush();
    const reload = await mount(server, options);
    await reload.widget.refresh();
    expect(reload.widget.unreadCount).toBe(1);
    expect(edgeOf(reload.root).hidden).toBe(true);
  });

  it("opens from a slot, shows the count on it, and gives the focus back", async () => {
    // happy-dom keeps the callback of an observer in a WeakRef, and the garbage collection drops it.
    vi.stubGlobal("WeakRef", class { constructor(private target: object) {} deref = () => this.target; });
    document.body.innerHTML = '<button data-agora-open>Feedback row</button><button id="own" aria-label="Help">?</button>';
    const { server, options } = reply();
    const { root, widget } = await mount(server, options);
    const slot = document.querySelector<HTMLButtonElement>("[data-agora-open]")!;
    const own = document.getElementById("own")!;
    const free = widget.bind(own);
    expect(slot.getAttribute("data-agora-unread")).toBe("0");
    slot.click();
    expect(isPanel(root)).toBe(true);
    widget.close();
    expect(document.activeElement).toBe(slot);
    await widget.refresh();
    expect(slot.getAttribute("data-agora-unread")).toBe("1");
    expect(slot.getAttribute("aria-label")).toBe("Feedback row, 1 new reply");
    expect(own.getAttribute("aria-label")).toBe("Help, 1 new reply");
    free();
    expect(own.getAttribute("aria-label")).toBe("Help");
    expect(own.hasAttribute("data-agora-unread")).toBe(false);

    const later = document.createElement("div");
    later.innerHTML = "<button data-agora-open>Later</button>";
    document.body.append(later);
    await settle();
    expect(later.firstElementChild!.getAttribute("data-agora-unread")).toBe("1");
    widget.bind(own);
    widget.destroy();
    expect(own.getAttribute("aria-label")).toBe("Help");
    expect(slot.hasAttribute("data-agora-unread")).toBe(false);
  });

  it("tells each state", async () => {
    const states: string[] = [];
    const { root, widget } = await mountEdge({ onStateChange: (s) => states.push(s), intro: false });
    widget.open();
    widget.point();
    key({ key: "Escape", code: "Escape" });
    await submit(root);
    widget.close();
    expect(states).toEqual(["compose", "point", "compose", "sending", "sent", "rest"]);
  });
});

describe("large half dot", () => {
  const HOURS_8 = 28_800_000;
  const NOW = Date.UTC(2026, 0, 1);
  const RECEIPT = JSON.stringify([{ id: 7, token: "agt_t", kind: "bug", title: "T", createdAt: 1, lastSeenAt: 9 }]);
  beforeEach(() => void vi.useFakeTimers({ now: NOW }));

  /** A device that keeps its storage between the page loads. */
  function device(stored: object | null = null, more: Record<string, string> = {}) {
    const storage = memoryStorage({ ...(stored && { "agora:app:mark": JSON.stringify(stored) }), ...more });
    return {
      storage,
      mark: () => JSON.parse((storage.getItem("agora:app:mark") as string | null) ?? "null"),
      async load(extra: Partial<AgoraWidgetOptions> = {}) {
        const { root, widget } = await mount(async () => json(201, {}), { storage, namespace: "app", ...extra });
        const edge = root.querySelector<HTMLButtonElement>(".edge")!;
        return { root, widget, edge, isLarge: () => edge.classList.contains("big"), note: () => root.querySelector(".tab.open")?.textContent };
      },
    };
  }

  it("shows in 5 visits that start 8 hours or more apart", async () => {
    const { load, mark } = device();
    for (let visit = 1; visit <= 5; visit++) {
      expect((await load()).isLarge()).toBe(true);
      expect(mark()).toMatchObject({ met: false, seen: visit, at: Date.now() });
      vi.setSystemTime(Date.now() + HOURS_8 - 1);
      expect((await load()).isLarge()).toBe(true);
      expect(mark().seen).toBe(visit);
      vi.setSystemTime(Date.now() + 1);
    }
    expect((await load()).isLarge()).toBe(false);
    expect(mark().seen).toBe(5);
  });

  it("stays while the note shows and after a press in the app", async () => {
    const { load, mark } = device();
    const { isLarge, note } = await load();
    expect(mark().said).toBe(false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(note()).toBe("Problem or idea?");
    expect(mark().said).toBe(true);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true, composed: true }));
    expect(note()).toBeUndefined();
    expect(isLarge()).toBe(true);
    const reload = await load();
    await vi.advanceTimersByTimeAsync(3000);
    expect(reload.note()).toBeUndefined();
    expect(reload.isLarge()).toBe(true);
  });

  it.each<[string, (dot: { widget: AgoraWidget; edge: HTMLElement }) => void]>([
    ["a press on the dot", ({ edge }) => edge.click()],
    ["an element of the app", () => document.querySelector<HTMLElement>("[data-agora-open]")!.click()],
    ["open()", ({ widget }) => widget.open()],
    ["point()", ({ widget }) => widget.point()],
  ])("ends for good after %s", async (_, act) => {
    document.body.innerHTML = "<button data-agora-open>Help</button>";
    const { load, mark } = device();
    const dot = await load();
    act(dot);
    expect(mark().met).toBe(true);
    dot.widget.close();
    expect(dot.isLarge()).toBe(false);
    expect((await load()).isLarge()).toBe(false);
  });

  it("stays if the code of the panel does not load", async () => {
    const original = parts.panel;
    parts.panel = () => Promise.reject(new Error("offline"));
    const { load, mark } = device();
    const { edge, isLarge } = await load();
    edge.click();
    await vi.advanceTimersByTimeAsync(0);
    parts.panel = original;
    expect(mark().met).toBe(false);
    expect(isLarge()).toBe(true);
  });

  it.each<[string, object | null, Record<string, string>, boolean]>([
    // The version before `seen` set `met` when the note showed.
    ["the mark of the old version", { met: true }, {}, true],
    ["the mark of this version", { met: true, seen: 1 }, {}, false],
    ["a receipt and no mark", null, { "agora:app:receipts": RECEIPT }, false],
    ["a receipt and the mark of the old version", { met: true }, { "agora:app:receipts": RECEIPT }, false],
  ])("shows no note for %s", async (_, stored, more, large) => {
    const { load } = device(stored, more);
    const { widget, isLarge, note } = await load();
    expect(isLarge()).toBe(large);
    widget.introduce();
    await vi.advanceTimersByTimeAsync(2000);
    expect(note()).toBeUndefined();
  });

  it("ends for a person of the old version after one open", async () => {
    const { load, mark } = device({ met: true, hidden: false });
    (await load()).widget.open();
    expect(mark()).toMatchObject({ met: true, seen: 1 });
    expect((await load()).isLarge()).toBe(false);
  });

  it("waits with the note for introduce() with `manual`", async () => {
    const { load } = device();
    const { widget, isLarge, note } = await load({ intro: "manual" });
    await vi.advanceTimersByTimeAsync(3000);
    expect(isLarge()).toBe(true);
    expect(note()).toBeUndefined();
    widget.introduce();
    expect(note()).toBe("Problem or idea?");
    widget.introduce();
    await vi.advanceTimersByTimeAsync(5200);
    widget.introduce();
    expect(note()).toBeUndefined();
  });

  it("does not lose an introduce() right after the mount", async () => {
    const { storage } = device();
    const widget = mountAgoraWidget({ endpoint: "https://x.icp.net", apiKey: "agp_0123456789abcdef0123456789abcdef", storage, intro: "manual" });
    mounted.push(widget);
    widget.introduce();
    await vi.advanceTimersByTimeAsync(0);
    expect(widget.state).toBe("intro");
  });

  it("never shows with `intro: false`, and shows no note", async () => {
    const { load, mark } = device();
    const { widget, isLarge, note } = await load({ intro: false });
    widget.introduce();
    await vi.advanceTimersByTimeAsync(2000);
    expect(isLarge()).toBe(false);
    expect(note()).toBeUndefined();
    expect(mark()).toBeNull();
  });

  it("is not there while a reply waits", async () => {
    const { server, options } = reply();
    const { root, widget } = await mount(server, options);
    await widget.refresh();
    expect(root.querySelector(".edge")!.className).toMatch(/unread/);
    expect(root.querySelector(".edge")!.className).not.toMatch(/big/);
  });

  it("counts no visit while the app hides the dot", async () => {
    const { load, mark } = device();
    const { widget, isLarge } = await load({ hidden: true });
    expect(mark()).toBeNull();
    widget.setHidden(false);
    expect(isLarge()).toBe(true);
    expect(mark().seen).toBe(1);
  });

  it("counts a visit when the person comes back to the tab", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const { load, mark } = device();
    await load();
    expect(mark()).toBeNull();
    const show = () => document.dispatchEvent(new Event("visibilitychange"));
    hidden.mockReturnValue(false);
    show();
    expect(mark().seen).toBe(1);
    vi.setSystemTime(Date.now() + HOURS_8);
    show();
    expect(mark().seen).toBe(2);
    hidden.mockRestore();
  });

  it("shows nothing until a slow storage answers", async () => {
    const { storage } = device({ met: true, seen: 1 });
    const slow = { ...storage, getItem: (key: string) => new Promise<string | null>((r) => setTimeout(() => r(storage.getItem(key) as string | null), 50)) };
    const { root } = await mount(async () => json(201, {}), { storage: slow, namespace: "app" });
    const edge = root.querySelector<HTMLElement>(".edge")!;
    expect(edge.hidden).toBe(true);
    await vi.advanceTimersByTimeAsync(50);
    expect(edge.hidden).toBe(false);
    expect(edge.classList.contains("big")).toBe(false);
  });

  it("keeps the stored mark if the panel opens before a slow storage answers", async () => {
    const { storage, mark } = device({ met: false, hidden: true, seen: 3, at: NOW, said: true });
    let answer!: () => void;
    const answers = new Promise<void>((resolve) => (answer = resolve));
    const slow = {
      ...storage,
      getItem: async (key: string) => {
        const value = await storage.getItem(key);
        await answers;
        return value;
      },
    };
    const { widget } = await mount(async () => json(201, {}), { storage: slow, namespace: "app" });
    widget.open();
    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(mark()).toEqual({ met: true, hidden: true, seen: 3, at: NOW, said: true });
  });

  it("does not count or show the note after destroy()", async () => {
    const { storage, mark } = device();
    mountAgoraWidget({ endpoint: "https://x.icp.net", apiKey: "agp_0123456789abcdef0123456789abcdef", storage, namespace: "app" }).destroy();
    await vi.advanceTimersByTimeAsync(2000);
    expect(mark()).toBeNull();
  });
});

describe("Spanish", () => {
  const words = (labels: object, path = ""): [string, string][] =>
    Object.entries(labels).flatMap(([key, value]) =>
      typeof value === "string" ? [[path + key, value] as [string, string]] : words(value as object, `${path}${key}.`),
    );
  const slots = (labels: object) => words(labels).map(([key, value]) => [key, (value.match(/\{\w+\}/g) ?? []).sort().join()]);

  it("has each text, with the same slots", () => {
    const { footer: _notShown, ...english } = allLabels();
    expect(Object.fromEntries(slots(es))).toEqual(Object.fromEntries(slots(english)));
    // The count of new replies replaces the name of the entry point.
    expect(es.unreadLabel).toContain(es.button);
    expect(es.unreadLabelOne).toContain(es.button);
  });

  it("shows in the widget", async () => {
    const { root, widget } = await mount(async () => json(201, {}), { launcher: "edge", labels: es });
    widget.open();
    expect(root.querySelector(".edge")!.getAttribute("aria-label")).toBe("Comentarios");
    expect(root.querySelector(".panel")!.textContent).toContain("Señálalo");
  });
});
