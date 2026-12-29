import { InfinityGlyph } from "../components/InfinityGlyph";
import { SignInPanel } from "../components/SignInPanel";
import { Button } from "../landing/controls";
import { signInProps, useSignIn, type AppActions } from "../landing/useSignIn";

/** The first page of an install that has no landing page. */
export function SignInPage(actions: AppActions) {
  const session = useSignIn(actions);
  return (
    <div data-landing className="h-full bg-bg text-fg">
      <SignInPanel error={session.error}>
        <Button size="lg" className="w-full" busy={session.phase !== "idle"} icon={<InfinityGlyph />} {...signInProps(session)}>
          {session.phase === "waiting" ? "Waiting for Internet Identity…" : "Sign in with Internet Identity"}
        </Button>
      </SignInPanel>
    </div>
  );
}
