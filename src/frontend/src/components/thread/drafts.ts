import { useCallback, useSyncExternalStore } from "react";

export type Mode = "reply" | "note";
/** One draft for each mode: a private note must never become a reply. */
type Draft = Record<Mode, string>;

const KEY = "agora.drafts";
const EMPTY: Draft = { reply: "", note: "" };
const drafts = load();
const listeners = new Set<() => void>();

function load(): Map<number, Draft> {
  try {
    return new Map(JSON.parse(sessionStorage.getItem(KEY) ?? "[]"));
  } catch {
    return new Map();
  }
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const read = (id: number) => drafts.get(id) ?? EMPTY;

function write(id: number, mode: Mode, text: string) {
  const draft = { ...read(id), [mode]: text };
  if (draft.reply || draft.note) drafts.set(id, draft);
  else drafts.delete(id);
  save();
}

function save() {
  try {
    if (drafts.size) sessionStorage.setItem(KEY, JSON.stringify([...drafts]));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* no storage, or no space: the drafts stay in memory */
  }
  listeners.forEach((fn) => fn());
}

/** Clears a draft after its text is sent, unless you typed more in the meantime. */
export function clearSent(id: number, mode: Mode, sent: string) {
  if (read(id)[mode].trim() === sent) write(id, mode, "");
}

/** Clears each draft at sign-out. */
export function clearDrafts() {
  drafts.clear();
  save();
}

/** The drafts of a thread. They stay while you read other threads, and after a reload of the tab. */
export function useDraft(id: number) {
  const draft = useSyncExternalStore(subscribe, () => read(id));
  const setDraft = useCallback((mode: Mode, text: string) => write(id, mode, text), [id]);
  return [draft, setDraft] as const;
}
