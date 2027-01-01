import type { Identity } from "@icp-sdk/core/agent";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { createCanisterApi } from "../api/canister";
import { createMockApi } from "../api/mock";
import { errorMessage, type AgoraApi } from "../api/types";
import { clearDrafts } from "../components/thread/drafts";
import { client, needsSignIn, openSignIn, signInError } from "./auth";
import { clearSessionFlag, hasSessionFlag, IS_MOCK, MOCK_SIGNED_OUT, mockSignedOut, setSessionFlag } from "./boot";

type State =
  | { status: "loading" }
  | { status: "signed-out"; error: string | null }
  /** The device has a session, but Internet Identity did not answer. */
  | { status: "unreachable"; error: string }
  | { status: "signed-in"; api: AgoraApi };

interface SessionCtx {
  state: State;
  signingIn: boolean;
  /** Must be called synchronously from a click handler (Safari popup rules). */
  signIn: () => void;
  /** Tries to restore the session again. */
  retry: () => void;
  /** Ends the session, then loads `/` again. */
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionCtx | null>(null);

const SIGN_OUT_WAIT = 5_000;

function mockApi(): AgoraApi {
  const mock = new URLSearchParams(window.location.search).get("mock");
  return createMockApi({ isAdmin: mock !== "not-admin" && mock !== "setup", hasAdmin: mock !== "setup" });
}

function apiFor(identity: Identity): State {
  try {
    return { status: "signed-in", api: createCanisterApi(identity) };
  } catch (e) {
    return { status: "signed-out", error: errorMessage(e) };
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [signingIn, setSigningIn] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>(() => {
    if (IS_MOCK) {
      return mockSignedOut() ? { status: "signed-out", error: null } : { status: "signed-in", api: mockApi() };
    }
    return { status: "loading" };
  });

  // An expired session keeps the flag. Only `signOut` removes it.
  const signedIn = state.status === "signed-in";
  useEffect(() => {
    if (signedIn) setSessionFlag();
  }, [signedIn]);

  // Restore an existing II session, and leave the app when it ends (expiry, other tab).
  useEffect(() => {
    if (IS_MOCK) return;
    const c = client();
    let cancelled = false;
    // A sign-out in another tab removes the flag. After an expiry, the drafts stay for the next sign-in.
    const endDrafts = () => {
      if (!hasSessionFlag()) clearDrafts();
    };
    async function init() {
      if (!c.isAuthenticated()) {
        endDrafts();
        setState({ status: "signed-out", error: null });
        return;
      }
      try {
        const identity = await c.getIdentity();
        if (!cancelled) setState(apiFor(identity));
      } catch (e) {
        if (cancelled) return;
        setState(needsSignIn(e) ? { status: "signed-out", error: null } : { status: "unreachable", error: errorMessage(e) });
      }
    }
    void init();
    const unsub = c.subscribe(() => {
      if (!c.isAuthenticated()) {
        qc.clear();
        endDrafts();
        setState((s) => (s.status === "signed-in" || s.status === "unreachable" ? { status: "signed-out", error: null } : s));
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [qc, attempt]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  }, []);

  const signIn = useCallback(() => {
    if (IS_MOCK) {
      try {
        sessionStorage.removeItem(MOCK_SIGNED_OUT);
      } catch {
        /* ignore */
      }
      setState({ status: "signed-in", api: mockApi() });
      return;
    }
    setSigningIn(true);
    // Called synchronously in the click handler; the promise is handled below.
    openSignIn()
      .then(
        (identity) => {
          qc.clear();
          setState(apiFor(identity));
        },
        (e: unknown) => {
          setState({ status: "signed-out", error: signInError(e) });
        },
      )
      .finally(() => setSigningIn(false));
  }, [qc]);

  const signOut = useCallback(async () => {
    clearSessionFlag();
    clearDrafts();
    // The splash stays until `/` loads. A sign-in that starts before then would be lost.
    setState({ status: "loading" });
    qc.clear();
    if (IS_MOCK) {
      try {
        sessionStorage.setItem(MOCK_SIGNED_OUT, "1");
      } catch {
        /* ignore */
      }
    } else {
      const c = client();
      const ended = c.signOut().catch(() => {
        /* already signed out */
      });
      // This device is signed out at once. The call that ends the session on the network can be slow.
      await Promise.race([ended, new Promise((done) => setTimeout(done, SIGN_OUT_WAIT))]);
      if (c.isAuthenticated()) await ended;
    }
    window.location.assign("/");
  }, [qc]);

  const value = useMemo(() => ({ state, signingIn, signIn, retry, signOut }), [state, signingIn, signIn, retry, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession outside SessionProvider");
  return v;
}

/** The API for the signed-in user. Only valid inside the signed-in tree. */
export function useApi(): AgoraApi {
  const { state } = useSession();
  if (state.status !== "signed-in") throw new Error("useApi used while signed out");
  return state.api;
}
