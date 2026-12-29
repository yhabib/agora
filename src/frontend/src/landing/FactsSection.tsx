import { REPO } from "../lib/links";
import { ACCESS } from "./content";
import { buttonClass } from "./controls";
import { BODY, H2, RULE } from "./Section";
import { SignInCard } from "./SignInSection";
import type { SignIn } from "./useSignIn";

/** The section "Install", with the sign-in of this install. */
export function FactsSection({ session, returning }: { session: SignIn; returning: boolean }) {
  return (
    <section id="install" aria-labelledby="install-title" className={RULE}>
      <div className="grid gap-6 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-x-18">
        <div>
          <h2 id="install-title" className={H2}>
            {ACCESS.title}
          </h2>
          <p className={`mt-3 ${BODY}`}>{ACCESS.text}</p>
          <a href={REPO} className={buttonClass("ink", "lg", "mt-5 max-md:w-full")}>
            {ACCESS.button}
          </a>
          <p className="mt-4 text-[13px] leading-5 text-pretty text-fg-subtle">{ACCESS.private}</p>
        </div>
        <SignInCard session={session} returning={returning} />
      </div>
    </section>
  );
}
