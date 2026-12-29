import { mountAgoraWidget, parts, type AgoraWidget, type AgoraWidgetOptions } from "../widget.js";

export interface DotScript extends HTMLScriptElement {
  /** The page loaded `dot.js` a second time. */
  agoraAgain?: boolean;
}

declare global {
  interface Window {
    /** The dot of the script tag. It is there from the event `agora:ready` on. */
    agoraFeedback?: AgoraWidget;
  }
}

const READY = "agora:ready";
const READY_TIMEOUT_MS = 10_000;

/** Reads the `data-` attributes of the script tag. They are public: do not rename one. */
export function readOptions(tag: HTMLElement): AgoraWidgetOptions {
  const read = (name: string) => tag.getAttribute(`data-${name}`)?.trim() || undefined;
  const isOff = (name: string) => read(name) === "false";
  /** The value, if it is one of the known ones. */
  const oneOf = <T extends string>(name: string, ...values: T[]) => values.find((value) => value === read(name));

  const radius = read("radius");
  const version = read("app-version");
  const options: AgoraWidgetOptions = {
    endpoint: read("endpoint"),
    apiKey: read("key"),
    namespace: read("project"),
    teamName: read("team"),
    accentColor: read("color"),
    radius: radius === undefined || Number.isNaN(Number(radius)) ? undefined : Number(radius),
    fontFamily: read("font"),
    theme: oneOf("theme", "auto", "light", "dark"),
    launcher: oneOf("launcher", "edge", "pill", "icon"),
    position: read("side") === "left" ? "bottom-left" : undefined,
    userId: read("user"),
    defaultMetadata: version ? { appVersion: version } : undefined,
    point: isOff("point") ? false : oneOf("point", "controls", "labels"),
    intro: isOff("intro") ? false : oneOf("intro", "auto", "manual"),
    shortcut: isOff("shortcut") ? false : read("shortcut"),
    showEmail: isOff("email") ? false : undefined,
    hidden: tag.hasAttribute("data-hidden") && !isOff("hidden"),
  };
  return options;
}

/** Mounts the dot of a script tag. `again` loads the new `dot.js` after an upgrade of Agora. */
export async function mount(tag: DotScript | null, again: (error: unknown) => Promise<unknown>): Promise<void> {
  const options = tag && readOptions(tag);
  if (!options?.apiKey || !options.endpoint) {
    console.error("Agora: the script tag needs data-key and data-endpoint. Copy the tag from the project page in Agora.");
    return;
  }

  const { panel, pill } = parts;
  // The panel also loads before a press. Only a person who waits for it gets it open.
  parts.panel = (host) => panel(host).catch((error) => replace(error, () => host.isLoading));
  parts.pill = () => pill().catch((error) => replace(error, () => false));
  /** Waits for the new dot, which removes this one. Rejects if it does not come. */
  function replace(error: unknown, isWaiting: () => boolean): Promise<never> {
    return new Promise((_, reject) => {
      const onReady = () => {
        clearTimeout(timer);
        if (isWaiting()) window.agoraFeedback?.open();
      };
      const stop = () => {
        window.removeEventListener(READY, onReady);
        clearTimeout(timer);
        reject(error);
      };
      const timer = setTimeout(stop, READY_TIMEOUT_MS);
      window.addEventListener(READY, onReady, { once: true });
      again(error).catch(stop);
    });
  }

  if (/^es\b/i.test(tag?.getAttribute("data-lang") ?? "")) {
    // Without the file, the dot is in English.
    options.labels = await import("../locales/es.js").then(({ es }) => es, () => undefined);
  }
  // After an upgrade, the new code does not know the dot of the old code.
  window.agoraFeedback?.destroy();
  window.agoraFeedback = mountAgoraWidget(options);
  window.dispatchEvent(new Event(READY));
}
