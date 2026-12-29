import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { currentPath, hasSessionFlag, IS_MOCK, MOCK_SIGNED_OUT } from "../lib/boot";

export interface AppActions {
  /** Starts the app in this document, after a sign-in. */
  enterApp: () => void;
  /** Loads the code of the app before it is necessary. */
  warmApp: () => void;
}

type Phase = "idle" | "loading" | "waiting";
type AuthModule = typeof import("../lib/auth");

let auth: AuthModule | null = null;

async function loadAuth(): Promise<AuthModule> {
  auth = await import("../lib/auth");
  return auth;
}

function saveData(): boolean {
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
}

const noChange = () => () => {};

/** True if this device signed in before. The server render and the first client render give `false`. */
export function useReturning(): boolean {
  return useSyncExternalStore(noChange, hasSessionFlag, () => false);
}

/** False in the server render and in the first client render. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    noChange,
    () => true,
    () => false,
  );
}

/** The state that all sign-in buttons of the page share. */
export function useSignIn({ enterApp, warmApp }: AppActions) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const prepare = useCallback(() => {
    if (IS_MOCK || auth) return;
    loadAuth()
      .then(({ client }) => {
        // A session from before the flag existed. `enterApp` sets the flag, so this occurs one time for each device.
        if (currentPath() === "/" && !hasSessionFlag() && client().isAuthenticated()) enterApp();
      })
      // This is not an error for the person. A click on "Sign in" loads the code again.
      .catch(() => {});
  }, [enterApp]);

  // Load the sign-in code after the first paint, so that a click can open the window at once.
  useEffect(() => {
    if (saveData()) return;
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(prepare, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(prepare, 1200);
    return () => clearTimeout(id);
  }, [prepare]);

  const signIn = useCallback(() => {
    if (IS_MOCK) {
      try {
        sessionStorage.removeItem(MOCK_SIGNED_OUT);
      } catch {
        /* ignore */
      }
      enterApp();
      return;
    }
    if (busy.current) return;
    busy.current = true;
    setError(null);

    const stop = (message: string | null) => {
      busy.current = false;
      setPhase("idle");
      setError(message);
    };
    const run = ({ openSignIn, signInError }: AuthModule) => {
      setPhase("waiting");
      try {
        // Internet Identity opens a window, so this call must be in the task of the click.
        openSignIn().then(enterApp, (e: unknown) => stop(signInError(e)));
      } catch (e) {
        stop(signInError(e));
      }
      warmApp();
    };

    if (auth) {
      run(auth);
      return;
    }
    setPhase("loading");
    // The window can open only in the task of a click, and that task is over. "Try again" then opens it.
    loadAuth().then(
      () => stop("Sign-in failed: The window did not open."),
      () => stop("Sign-in failed: Couldn't reach the Internet Computer. Check your connection."),
    );
  }, [enterApp, warmApp]);

  const dismiss = useCallback(() => setError(null), []);

  return { phase, error, signIn, prepare, dismiss };
}

export type SignIn = ReturnType<typeof useSignIn>;

/** Props for each element that starts a sign-in. */
export function signInProps({ signIn, prepare }: SignIn) {
  return { onClick: signIn, onPointerEnter: prepare, onFocus: prepare, onTouchStart: prepare };
}
