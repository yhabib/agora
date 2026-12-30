// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, readOptions } from "../src/script/loader.js";
import { parts } from "../src/widget.js";

const KEY = "agp_0123456789abcdef0123456789abcdef";
const BASE = { "data-endpoint": "https://x.icp.net", "data-key": KEY };
const original = { ...parts };

function tag(attributes: Record<string, string>) {
  const element = document.createElement("script");
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}
const widgets = () => document.querySelectorAll("[data-agora-widget]").length;

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}")));
});
afterEach(() => {
  window.agoraFeedback?.destroy();
  window.agoraFeedback = undefined;
  Object.assign(parts, original);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("dot.js", () => {
  afterEach(() => {
    vi.doUnmock("../src/script/loader.js");
    vi.resetModules();
    Reflect.deleteProperty(document, "currentScript");
    document.body.replaceChildren();
  });

  /** Runs `dot.ts` with this `document.currentScript`, and returns the tag that it uses. */
  async function run(currentScript: Element) {
    Object.defineProperty(document, "currentScript", { value: currentScript, configurable: true });
    const mounted = vi.fn(async (_tag: unknown) => undefined);
    vi.resetModules();
    vi.doMock("../src/script/loader.js", () => ({ mount: mounted }));
    await import("../src/script/dot.js");
    await vi.waitFor(() => expect(mounted).toHaveBeenCalledOnce());
    return mounted.mock.calls[0]![0];
  }

  it("uses the script that runs", async () => {
    const script = tag(BASE);
    expect(await run(script)).toBe(script);
  });

  it("does not use an image with the name currentScript", async () => {
    // A script in the page would load its file, so the query gets the tag from here.
    const script = tag(BASE);
    vi.spyOn(document, "querySelector").mockReturnValue(script);
    const image = document.createElement("img");
    image.name = "currentScript";
    image.src = "https://evil.example/x/a.png";
    expect(await run(image)).toBe(script);
  });
});

describe("the script tag", () => {
  it("reads each attribute", () => {
    const options = readOptions(
      tag({
        ...BASE,
        "data-project": "my-app",
        "data-team": "My team",
        "data-color": "#0f6b4f",
        "data-radius": "6",
        "data-font": "inherit",
        "data-theme": "dark",
        "data-launcher": "pill",
        "data-side": "left",
        "data-user": "u-1",
        "data-app-version": "1.4.2",
        "data-point": "labels",
        "data-intro": "false",
        "data-shortcut": "false",
        "data-email": "false",
        "data-hidden": "",
      }),
    );
    expect(options).toEqual({
      endpoint: "https://x.icp.net",
      apiKey: KEY,
      namespace: "my-app",
      teamName: "My team",
      accentColor: "#0f6b4f",
      radius: 6,
      fontFamily: "inherit",
      theme: "dark",
      launcher: "pill",
      position: "bottom-left",
      userId: "u-1",
      defaultMetadata: { appVersion: "1.4.2" },
      point: "labels",
      intro: false,
      shortcut: false,
      showEmail: false,
      hidden: true,
    });
  });

  it("keeps the defaults for a value that it does not know", () => {
    const options = readOptions(tag({ ...BASE, "data-radius": "big", "data-theme": "blue", "data-launcher": "", "data-hidden": "false" }));
    expect(options).toMatchObject({ radius: undefined, theme: undefined, launcher: undefined, hidden: false });
  });

  it("mounts one dot, and tells the page", async () => {
    const onReady = vi.fn();
    window.addEventListener("agora:ready", onReady, { once: true });
    await mount(tag({ ...BASE, "data-lang": "es-MX" }), vi.fn());
    expect(widgets()).toBe(1);
    expect(onReady).toHaveBeenCalledOnce();
    expect(window.agoraFeedback!.state).toBe("rest");
  });

  it.each<Record<string, string> | null>([{ "data-key": KEY }, { "data-endpoint": "https://x.icp.net" }, null])("only writes an error without the key or the address", async (attributes) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await mount(attributes && tag(attributes), vi.fn());
    expect(error).toHaveBeenCalledOnce();
    expect(widgets()).toBe(0);
  });

  it("opens the new dot if an upgrade removed the panel of the old one", async () => {
    parts.panel = () => Promise.reject(new Error("gone"));
    const again = vi.fn(async () => {
      Object.assign(parts, original);
      await mount(tag(BASE), vi.fn());
    });
    await mount(tag(BASE), again);
    const old = window.agoraFeedback!;
    old.open();
    await vi.waitFor(() => expect(window.agoraFeedback!.state).toBe("compose"));
    expect(again).toHaveBeenCalledOnce();
    expect(window.agoraFeedback).not.toBe(old);
    expect(widgets()).toBe(1);
  });

  it("does not open the new dot if nobody pressed the old one", async () => {
    parts.panel = () => Promise.reject(new Error("gone"));
    const again = vi.fn(async () => {
      Object.assign(parts, original);
      await mount(tag(BASE), vi.fn());
    });
    await mount(tag(BASE), again);
    const old = window.agoraFeedback!;
    document.querySelector("[data-agora-widget]")!.shadowRoot!.querySelector(".edge")!.dispatchEvent(new MouseEvent("pointerenter"));
    await vi.waitFor(() => expect(window.agoraFeedback).not.toBe(old));
    await vi.dynamicImportSettled();
    expect(window.agoraFeedback!.state).toBe("rest");
  });

  it("keeps the old dot, with its error, if there is no new one", async () => {
    parts.panel = () => Promise.reject(new Error("offline"));
    const again = vi.fn((error: unknown) => Promise.reject(error));
    await mount(tag(BASE), again);
    window.agoraFeedback!.open();
    const root = document.querySelector("[data-agora-widget]")!.shadowRoot!;
    await vi.waitFor(() => expect(root.querySelector(".tab.open")?.textContent).toContain("offline"));
    // The next press tries again.
    window.agoraFeedback!.open();
    await vi.waitFor(() => expect(again).toHaveBeenCalledTimes(2));
  });
});
