import { InfinityGlyph } from "../components/InfinityGlyph";
import { IS_MOCK } from "../lib/boot";
import { SIGN_IN } from "./content";
import { Button, buttonClass } from "./controls";
import { signInProps, type SignIn } from "./useSignIn";

const SMALL = "mt-2.5 text-[13px] leading-5";

/** The card of the section "Install". */
export function SignInCard({ session, returning }: { session: SignIn; returning: boolean }) {
  return (
    <div className="min-w-0 rounded-[12px] border border-line-strong bg-surface p-4 md:p-6">
      <h3 className="mb-3.5 text-[18px] leading-6 font-[650] tracking-[-0.015em]">{SIGN_IN.title}</h3>
      {returning ? (
        <a href="/" className={buttonClass("secondary", "lg", "max-md:w-full")}>
          Open inbox
        </a>
      ) : (
        <Button
          variant="secondary"
          size="lg"
          className="max-md:w-full"
          busy={session.phase !== "idle"}
          icon={<InfinityGlyph />}
          {...signInProps(session)}
        >
          {session.phase === "waiting" ? "Waiting for Internet Identity…" : SIGN_IN.button}
        </Button>
      )}
      {/* The notice bar has the alert role, so this text has none. */}
      {session.error && <p className={`${SMALL} text-danger`}>{session.error}</p>}
      <noscript>
        <p className={`${SMALL} text-fg`}>Sign-in needs JavaScript.</p>
      </noscript>
      {!returning && (
        <>
          <p className={`${SMALL} text-fg-subtle`}>{IS_MOCK ? "Mock mode: no Internet Identity needed." : SIGN_IN.hint}</p>
          <p className={`${SMALL} text-fg-subtle`}>{SIGN_IN.noAccess}</p>
        </>
      )}
    </div>
  );
}
