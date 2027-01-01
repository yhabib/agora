import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Outlet, useLocation } from "react-router";
import { useMe } from "../api/queries";
import { errorMessage } from "../api/types";
import { InfinityGlyph } from "../components/InfinityGlyph";
import { Panel, SignInPanel } from "../components/SignInPanel";
import { Splash } from "../components/Splash";
import { Button } from "../components/ui";
import { hasSessionFlag } from "../lib/boot";
import { useSession } from "../lib/session";
import { NoAccess } from "./NoAccess";

/** Session + admin gate in front of every app route. */
export function Gate() {
  const { state, retry } = useSession();
  if (state.status === "loading") return <Splash />;
  if (state.status === "signed-out") return <SignIn error={state.error} />;
  if (state.status === "unreachable") return <GateError message={state.error} onRetry={retry} />;
  return <AdminGate />;
}

function AdminGate() {
  const me = useMe();
  const { pathname } = useLocation();
  const cache = useQueryClient().getQueryCache();
  // The backend refuses the queries of a person who is not an admin. That error must not show before the answer of `whoami`.
  const refused = useSyncExternalStore(
    (changed) => cache.subscribe(changed),
    () => cache.getAll().some((q) => q.state.status === "error"),
  );
  // The empty inbox does not wait for `whoami`, so its queries start at once. The other pages have content without data.
  if (me.isPending) return hasSessionFlag() && !refused && /^\/(inbox\b|$)/.test(pathname) ? <Outlet /> : <Splash />;
  if (me.isError) return <GateError message={errorMessage(me.error)} onRetry={() => void me.refetch()} />;
  if (!me.data.isAdmin) return <NoAccess principal={me.data.principal} />;
  return <Outlet />;
}

function SignIn({ error }: { error: string | null }) {
  const { signIn, signingIn } = useSession();
  return (
    <SignInPanel error={error}>
      <Button
        variant="primary"
        size="lg"
        className="w-full"
        loading={signingIn}
        onClick={() => {
          // Synchronous call inside the click handler so the II popup isn't blocked.
          try {
            signIn();
          } catch {
            /* reported through session state */
          }
        }}
      >
        {!signingIn && <InfinityGlyph />}
        {signingIn ? "Waiting for Internet Identity…" : "Sign in with Internet Identity"}
      </Button>
    </SignInPanel>
  );
}

function GateError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { signOut } = useSession();
  return (
    <Panel>
      <div className="p-6 text-center">
        <div className="mx-auto flex size-10 items-center justify-center rounded-xl bg-danger/10 text-danger">
          <AlertCircle className="size-5" />
        </div>
        <h1 className="mt-4 text-[15px] font-semibold">Couldn't reach Agora</h1>
        <p className="mt-1 text-sm text-fg-muted">{message}</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="ghost" onClick={() => void signOut()}>
            Sign out
          </Button>
          <Button variant="primary" onClick={onRetry}>
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
        </div>
      </div>
    </Panel>
  );
}
