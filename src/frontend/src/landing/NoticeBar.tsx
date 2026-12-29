import { AlertCircle, X } from "lucide-react";
import { Button, Container } from "./controls";
import { signInProps, type SignIn } from "./useSignIn";

/** Shows a failed sign-in, below the header. */
export function NoticeBar({ session }: { session: SignIn }) {
  if (session.error === null) return null;
  return (
    <div role="alert" className="sticky top-14 z-30 border-b border-line bg-surface">
      <Container className="flex flex-col gap-3 py-3 md:flex-row md:items-center">
        <p className="flex min-w-0 flex-1 items-start gap-2 text-base text-danger [overflow-wrap:anywhere]">
          <AlertCircle className="mt-[3px] size-4 shrink-0" aria-hidden />
          {session.error}
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" className="max-md:flex-1" {...signInProps(session)}>
            Try again
          </Button>
          <button
            type="button"
            aria-label="Close"
            onClick={session.dismiss}
            className="press grid size-8 place-items-center rounded-lg text-fg-muted hover:bg-hover hover:text-fg max-md:size-11"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </Container>
    </div>
  );
}
