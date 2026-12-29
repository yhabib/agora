import { describe, expect, it } from "vitest";
import { collectAutoMetadata, mergeMetadata, parseUserAgent } from "../src/index.js";

describe("parseUserAgent", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1",
      { os: "iOS 17.2", browser: "Safari 17.2" },
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
      { os: "macOS", browser: "Chrome 130" },
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0",
      { os: "Windows 10+", browser: "Edge 130" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
      { os: "Android 14", browser: "Chrome 130" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",
      { os: "Android", browser: "Chrome 130" },
    ],
    [
      "Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.0.0 Mobile Safari/537.36",
      { os: "Android 10", browser: "Chrome 88" },
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1 Safari/605.1.15",
      { os: "macOS 10.14", browser: "Safari 14.1" },
    ],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0", { os: "Linux", browser: "Firefox 132" }],
  ])("%s", (ua, expected) => {
    expect(parseUserAgent(ua)).toEqual(expected);
  });

  it("detects iPadOS desktop-class UA via touch points", () => {
    const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15";
    expect(parseUserAgent(ua, 5).os).toBe("iPadOS");
  });
});

describe("collectAutoMetadata", () => {
  it("collects browser fields and strips query and hash from the URL", () => {
    const g = {
      document: {},
      navigator: { userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0", language: "de-DE" },
      location: { origin: "https://app.example.com", pathname: "/settings", protocol: "https:", search: "?token=secret" },
    } as unknown as typeof globalThis;
    const meta = collectAutoMetadata(g);
    expect(meta).toMatchObject({
      platform: "web",
      os: "Linux",
      browser: "Firefox 132",
      locale: "de-DE",
      url: "https://app.example.com/settings",
    });
    expect(typeof meta.timezone).toBe("string");
  });

  it("recognizes React Native", () => {
    const g = { navigator: { product: "ReactNative" } } as unknown as typeof globalThis;
    expect(collectAutoMetadata(g).platform).toBe("react-native");
  });

  it("collects nothing platform-specific in Node", () => {
    const meta = collectAutoMetadata({} as typeof globalThis);
    expect(meta.platform).toBeUndefined();
    expect(meta.url).toBeUndefined();
  });
});

describe("mergeMetadata", () => {
  it("lets later layers win, stringifies, drops nullish and enforces limits", () => {
    const auto = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`auto${i}`, "x"]));
    const merged = mergeMetadata(auto, { appVersion: "1.0", platform: "web" }, {
      platform: "ios",
      count: 2,
      flag: false,
      removed: null,
      ["k".repeat(60)]: "v".repeat(600),
    });
    expect(Object.keys(merged)).toHaveLength(20);
    expect(merged.platform).toBe("ios");
    expect(merged.count).toBe("2");
    expect(merged.flag).toBe("false");
    expect(merged).not.toHaveProperty("removed");
    expect(merged.appVersion).toBe("1.0");
    expect(merged["k".repeat(50)]).toBe("v".repeat(500));
    expect(merged).not.toHaveProperty("auto0");
  });
});
