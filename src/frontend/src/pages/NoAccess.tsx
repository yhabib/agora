import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Copy, LogOut, RefreshCw } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { keys, useHasAdmin } from "../api/queries";
import { AgoraError, errorMessage, type Me } from "../api/types";
import { Logo } from "../components/Logo";
import { Panel } from "../components/SignInPanel";
import { Splash } from "../components/Splash";
import { Button, FieldError, Textarea } from "../components/ui";
import { useCopy } from "../lib/clipboard";
import { networkFlag } from "../lib/ic";
import { useApi, useSession } from "../lib/session";

/** A signed-in person who is not an admin. On a new install, this person can become the first admin. */
export function NoAccess({ principal }: { principal: string }) {
  const hasAdmin = useHasAdmin();
  if (hasAdmin.isPending) return <Splash />;
  return hasAdmin.data === false ? <FirstAdmin principal={principal} /> : <AskAdmin principal={principal} />;
}

function Card({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  const { signOut } = useSession();
  return (
    <Panel wide>
      <div className="flex items-center justify-between border-b border-line py-2.5 pr-3 pl-5">
        <Logo />
        <Button size="sm" variant="ghost" onClick={() => void signOut()}>
          <LogOut className="size-3.5" />
          Sign out
        </Button>
      </div>
      <div className="space-y-5 p-5">
        <div>
          <h1 className="text-lg leading-6 font-[650] tracking-[-0.015em] text-fg">{title}</h1>
          <p className="mt-1.5 text-sm text-pretty text-fg-muted">{text}</p>
        </div>
        {children}
      </div>
    </Panel>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, copy] = useCopy();
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-fg-muted">{label}</div>
      <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 py-2 pr-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-xs leading-6 break-all text-fg">{value}</code>
        <Button size="sm" onClick={() => copy(value)} aria-label={`Copy: ${label}`}>
          {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

function More({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group border-t border-line pt-3">
      <summary className="flex min-h-7 w-fit cursor-pointer list-none items-center gap-1 text-sm font-medium text-fg max-md:min-h-11 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 text-fg-subtle transition-transform duration-150 group-open:rotate-90" aria-hidden />
        {summary}
      </summary>
      <div className="mt-2 space-y-3 text-sm text-pretty text-fg-muted">{children}</div>
    </details>
  );
}

function CheckAgain({ still }: { still: string }) {
  const qc = useQueryClient();
  const [state, setState] = useState<"idle" | "checking" | "done">("idle");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button
        loading={state === "checking"}
        onClick={async () => {
          setState("checking");
          await Promise.all([qc.invalidateQueries({ queryKey: keys.me }), qc.invalidateQueries({ queryKey: keys.hasAdmin })]);
          setState("done");
        }}
      >
        {state !== "checking" && <RefreshCw className="size-3.5" />}
        Check again
      </Button>
      <span role="status" className="text-sm text-fg-muted">
        {state === "done" && still}
      </span>
    </div>
  );
}

function AddCommand({ principal }: { principal: string }) {
  const { canisterId } = useApi();
  return (
    <CopyRow
      label="Command to add this principal"
      value={`icp canister call ${networkFlag()} ${canisterId} addAdmin '(principal "${principal}")'`}
    />
  );
}

function AskAdmin({ principal }: { principal: string }) {
  return (
    <Card
      title="You have no access yet"
      text="Send your principal to an admin of this Agora. The admin adds it in Settings, under Admins."
    >
      <CopyRow label="Your principal" value={principal} />
      <CheckAgain still="This principal still has no access." />
      <More summary="No admin can sign in?">
        <p>
          A controller of the backend canister can add an admin with the <CliLink />.
        </p>
        <AddCommand principal={principal} />
      </More>
    </Card>
  );
}

function CliLink() {
  return (
    <a
      href="https://cli.internetcomputer.org/"
      target="_blank"
      rel="noreferrer noopener"
      className="text-fg underline decoration-line-strong underline-offset-[3px] hover:decoration-fg"
    >
      icp CLI
    </a>
  );
}

const WRONG_CODE = "This code is not correct. Copy the newest line that has “Setup code:”.";

/** The code in a pasted text, which can be the full line of the log. */
function codeIn(text: string): string | null {
  return /(?<![0-9a-f])[0-9a-f]{4}(?:[ -]?[0-9a-f]{4}){7}(?![0-9a-f])/i.exec(text)?.[0] ?? null;
}

function FirstAdmin({ principal }: { principal: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [written, setWritten] = useState<string | null>(null);

  const claim = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const code = codeIn(text);
    if (!code) {
      setError(text.trim() ? WRONG_CODE : "Paste the setup code.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.claimAdmin(code);
      // The backend refused the queries that ran before.
      qc.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== keys.me[0] && queryKey[0] !== keys.hasAdmin[0] });
      qc.setQueryData<Me>(keys.me, (me) => me && { ...me, isAdmin: true });
    } catch (e) {
      // `invalid` is also the code of a call that the canister rejects, so the text decides.
      const wrong = e instanceof AgoraError && /^invalid setup code$/i.test(e.message);
      const limited = e instanceof AgoraError && e.code === "rateLimited";
      setError(wrong ? WRONG_CODE : limited ? "Too many wrong codes. Wait one minute, then try again." : errorMessage(e));
      // Another person can be the admin now. If the answer of the call was lost, it is this person.
      if (!wrong && !limited) {
        void qc.invalidateQueries({ queryKey: keys.me });
        void qc.invalidateQueries({ queryKey: keys.hasAdmin });
      }
    } finally {
      setBusy(false);
    }
  };

  const write = async () => {
    setWritten("Please wait…");
    try {
      await api.writeSetupCode();
      setWritten("Done. Load the log again, and look at the last lines.");
    } catch (e) {
      const early = e instanceof AgoraError && e.code === "rateLimited";
      setWritten(early ? "The code was written less than one minute ago. Look at the last lines of the log." : errorMessage(e));
      if (!early) void qc.invalidateQueries({ queryKey: keys.hasAdmin });
    }
  };

  return (
    <Card
      title="Set up this Agora"
      text="It has no admin yet. Enter the setup code to become the first one. The backend canister wrote the code to its log."
    >
      <ol className="list-decimal space-y-2 pl-5 text-sm text-pretty text-fg marker:text-fg-subtle">
        <li>
          In your engine console, open the app <b className="font-semibold">Agora</b>, then the canister <b className="font-semibold">Backend</b>,
          then its <b className="font-semibold">Logs</b> tab.
        </li>
        <li>
          Copy the newest line that has <code className="font-mono text-xs">Setup code:</code>
        </li>
        <li>Paste it here.</li>
      </ol>
      <form onSubmit={claim} noValidate>
        <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-fg-muted">
          Setup code
        </label>
        {/* A phone is not wide enough for the code, so the field gets a second line there. */}
        <Textarea
          id={id}
          code
          minRows={1}
          maxRows={4}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }}
          readOnly={busy}
          placeholder="0000-0000-0000-0000-0000-0000-0000-0000"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          invalid={error !== null}
          aria-invalid={error !== null}
          aria-describedby={`${id}-error`}
        />
        <div id={`${id}-error`}>
          <FieldError>{error}</FieldError>
        </div>
        <Button type="submit" variant="primary" size="lg" className="mt-3 w-full" loading={busy}>
          Become the admin
        </Button>
      </form>
      <p className="text-xs leading-[18px] text-pretty text-fg-subtle">
        The code works one time. Each person who can read the log can use it, so do this step at once after the install. You
        can add more admins later, in Settings.
      </p>
      <div className="space-y-3">
        <More summary="The log has no setup code">
          <p>The log keeps only its newest lines. The canister can write the code again.</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button onClick={() => void write()}>Write the code again</Button>
            <span role="status">{written}</span>
          </div>
        </More>
        <More summary="Use the icp CLI">
          <p>
            With the <CliLink />, a controller of the canister can read the log, or add you with no code.
          </p>
          <CopyRow label="Command to read the log" value={`icp canister logs ${networkFlag()} ${api.canisterId}`} />
          <AddCommand principal={principal} />
          <CheckAgain still="This principal is not an admin yet." />
        </More>
      </div>
    </Card>
  );
}
