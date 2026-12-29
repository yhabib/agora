import { AlertCircle } from "lucide-react";
import type { ReactNode } from "react";
import { IS_MOCK } from "../lib/boot";
import { ABOUT } from "../lib/links";
import { LogoMark } from "./Logo";

/** A card in the center of the page. */
export function Panel({ wide, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center px-4 py-10 md:py-16">
      <main className={`anim-rise w-full ${wide ? "max-w-[460px]" : "max-w-[360px]"} rounded-2xl border border-line bg-surface`}>
        {children}
      </main>
    </div>
  );
}

/** The sign-in of the app and of the small first page. `children` is the button. */
export function SignInPanel({ error, children }: { error: string | null; children: ReactNode }) {
  return (
    <Panel>
      <div className="flex flex-col items-center p-6 text-center">
        <LogoMark className="size-12" />
        <h1 className="mt-4 text-xl font-[650] tracking-[-0.02em] text-fg">Agora</h1>
        <p className="mt-1 text-sm text-balance text-fg-muted">One inbox for the feedback from all your apps.</p>
        <div className="mt-6 w-full">{children}</div>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-2 text-left text-sm text-danger [overflow-wrap:anywhere]">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
        <noscript>
          <p className="mt-3 text-sm text-fg">Sign-in needs JavaScript.</p>
        </noscript>
        <p className="mt-4 text-xs text-balance text-fg-subtle">
          {IS_MOCK ? "Mock mode: no Internet Identity needed." : "Passkeys, Google, Apple or Microsoft. No passwords."}
        </p>
        <a
          href={ABOUT}
          className="mt-2 text-xs text-fg-muted underline decoration-line-strong underline-offset-[3px] hover:text-fg max-md:py-3.5"
        >
          What is Agora?
        </a>
      </div>
    </Panel>
  );
}
