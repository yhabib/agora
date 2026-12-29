import { Logo } from "../components/Logo";
import { IS_MOCK } from "../lib/boot";
import { NAV } from "./content";
import { Button, buttonClass, Container } from "./controls";
import { signInProps, type SignIn } from "./useSignIn";

export function Header({ session, returning }: { session: SignIn; returning: boolean }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg">
      <Container className="flex h-14 items-center gap-2.5">
        <a href="/" aria-label="Agora, home" className="flex max-md:py-2.5">
          <Logo />
        </a>
        {IS_MOCK && (
          <span className="rounded-md border border-note-line bg-note px-1.5 text-[10px] leading-4 font-semibold text-note-fg">
            MOCK
          </span>
        )}
        <nav aria-label="Page" className="ml-auto flex gap-5 text-base font-medium text-fg-muted max-md:hidden">
          {NAV.map(({ text, target }) => (
            <a key={target} href={target} className="py-1.5 transition-colors duration-100 hover:text-fg">
              {text}
            </a>
          ))}
        </nav>
        <div className="flex max-md:ml-auto md:ml-3">
          {returning ? (
            <a href="/" className={buttonClass("secondary")}>
              Open inbox
            </a>
          ) : (
            <Button busy={session.phase !== "idle"} {...signInProps(session)}>
              Sign in
            </Button>
          )}
        </div>
      </Container>
    </header>
  );
}
