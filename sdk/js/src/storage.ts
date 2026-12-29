import type { AgoraStorage } from "./types.js";

/** Keeps receipts in memory only. Threads are forgotten when the process ends. */
export function memoryStorage(initial?: Record<string, string>): AgoraStorage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

/**
 * Wraps `window.localStorage`. Returns `undefined` when it is unavailable or blocked
 * (Node, Safari private mode with a full quota, sandboxed iframes…).
 */
export function localStorageAdapter(): AgoraStorage | undefined {
  let ls: Storage | undefined;
  try {
    ls = (globalThis as { localStorage?: Storage }).localStorage;
    if (!ls) return undefined;
    const probe = "__agora_probe__";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
  } catch {
    return undefined;
  }
  const store = ls;
  return {
    getItem: (key) => {
      try {
        return store.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key, value) => store.setItem(key, value),
    removeItem: (key) => store.removeItem(key),
  };
}

/** `localStorageAdapter()` when available, otherwise `memoryStorage()`. */
export function defaultStorage(): AgoraStorage {
  return localStorageAdapter() ?? memoryStorage();
}
