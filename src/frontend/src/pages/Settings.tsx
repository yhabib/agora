import { Principal } from "@icp-sdk/core/principal";
import { BookOpen, Monitor, Moon, Plus, ShieldCheck, Sun, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useAddAdmin, useAdmins, useMe, useRemoveAdmin } from "../api/queries";
import { errorMessage } from "../api/types";
import { MobileBar } from "../components/AppShell";
import { LogoMark } from "../components/Logo";
import { Button, ConfirmDialog, CopyButton, buttonClass, FieldError, IconButton, Input, Segmented, Skeleton } from "../components/ui";
import { IS_MOCK } from "../lib/ic";
import { REPO } from "../lib/links";
import { useApi } from "../lib/session";
import { useTheme, type ThemePref } from "../lib/theme";

function validPrincipal(text: string): string | null {
  const t = text.trim();
  if (!t) return null;
  try {
    Principal.fromText(t);
  } catch {
    return "That isn't a valid principal. Copy the full text, for example aaaaa-bbbbb-…-cae.";
  }
  if (t === "2vxsx-fae") return "The anonymous principal can't be an admin.";
  return null;
}

export function SettingsPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MobileBar title="Settings" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[720px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <header className="mb-2 max-md:hidden">
            <h1 className="text-xl font-[650] tracking-[-0.02em]">Settings</h1>
          </header>
          <Account />
          <Admins />
          <Appearance />
          <About />
        </div>
      </div>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line py-8 last:border-b-0">
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-fg-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

function Account() {
  const me = useMe();
  return (
    <Section title="Your account" description="You sign in with Internet Identity. This is your principal for Agora.">
      <div className="flex items-center gap-2 rounded-lg border border-line bg-surface py-2 pr-2 pl-3">
        <code className="min-w-0 flex-1 font-mono text-xs leading-5 break-all">{me.data?.principal ?? "…"}</code>
        {me.data && <CopyButton text={me.data.principal} label="Copy principal" toastLabel="Principal copied" size="sm" />}
      </div>
      {me.data?.isController && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-fg-muted">
          <ShieldCheck className="size-3.5 text-ok" /> You're also a controller of the backend canister.
        </p>
      )}
    </Section>
  );
}

function Admins() {
  const admins = useAdmins();
  const me = useMe();
  const add = useAddAdmin();
  const remove = useRemoveAdmin();
  const [draft, setDraft] = useState("");
  const [touched, setTouched] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const error = validPrincipal(draft);
  const list = admins.data ?? [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!draft.trim() || error) return;
    add.mutate(draft.trim(), {
      onSuccess: () => {
        toast.success("Admin added");
        setDraft("");
        setTouched(false);
      },
    });
  };

  return (
    <Section title="Admins" description={
        <>
          Admins can read and reply to all feedback, and manage projects and admins. To add a person, ask them to sign in at{" "}
          <span className="font-medium break-words text-fg">{window.location.origin}</span>. Agora then shows them the principal
          that you need.
        </>
      }>
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
        {admins.isPending &&
          [0, 1].map((i) => (
            <li key={i} className="px-4 py-3">
              <Skeleton className="h-4 w-3/4" />
            </li>
          ))}
        {admins.isError && <li className="px-4 py-3 text-sm text-danger">{errorMessage(admins.error)}</li>}
        {list.map((p) => {
          const self = p === me.data?.principal;
          return (
            <li key={p} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-3 font-mono text-[10px] font-semibold text-fg-muted">
                {p.slice(0, 2)}
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-xs" title={p}>
                {p}
              </code>
              {self && <span className="rounded-lg bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-fg">You</span>}
              <CopyButton text={p} label="Copy principal" />
              <IconButton
                label={list.length <= 1 ? "Can't remove the last admin" : "Remove admin"}
                disabled={list.length <= 1}
                onClick={() => setRemoving(p)}
                variant="ghost-danger"
              >
                <Trash2 className="size-3.5" />
              </IconButton>
            </li>
          );
        })}
      </ul>
      <form onSubmit={submit} className="mt-3" noValidate>
        <div className="flex gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => draft && setTouched(true)}
            placeholder="Principal to add"
            aria-label="Principal to add as admin"
            look="code"
            spellCheck={false}
            autoComplete="off"
            invalid={touched && !!error}
          />
          <Button type="submit" size="field" loading={add.isPending} disabled={!draft.trim()}>
            <Plus className="size-3.5" />
            Add admin
          </Button>
        </div>
        <FieldError>{touched && error}</FieldError>
      </form>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing === me.data?.principal ? "Remove yourself as admin?" : "Remove admin?"}
        description={
          removing === me.data?.principal
            ? "You'll lose access to Agora immediately. Another admin or a controller can add you back."
            : <>This principal will lose access to Agora immediately.<code className="mt-2 block font-mono text-xs break-all text-fg">{removing}</code></>
        }
        confirmLabel="Remove"
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          removing &&
          remove.mutate(removing, {
            onSuccess: () => {
              toast.success("Admin removed");
              setRemoving(null);
            },
          })
        }
      />
    </Section>
  );
}

function Appearance() {
  const { theme, setTheme } = useTheme();
  return (
    <Section title="Appearance" description="Use the theme of your system, or select one.">
      <Segmented<ThemePref>
        label="Theme"
        value={theme}
        onChange={setTheme}
        options={[
          { value: "system", label: "System", icon: <Monitor className="size-3.5" /> },
          { value: "light", label: "Light", icon: <Sun className="size-3.5" /> },
          { value: "dark", label: "Dark", icon: <Moon className="size-3.5" /> },
        ]}
      />
    </Section>
  );
}

function About() {
  const api = useApi();
  return (
    <Section title="About">
      <div className="flex items-center gap-3">
        <LogoMark className="size-9" />
        <div>
          <div className="text-sm font-semibold">Agora</div>
          <div className="text-xs text-fg-muted">
            Version {__APP_VERSION__} · {IS_MOCK ? "mock data" : "Internet Computer"}
            {__SITE_URL__ && (
              <>
                {" · "}
                <a href="/about" className="text-fg underline decoration-line-strong underline-offset-[3px] hover:decoration-fg">
                  About Agora
                </a>
              </>
            )}
          </div>
        </div>
      </div>
      <dl className="mt-4 space-y-1.5 text-sm">
        <div className="flex gap-3">
          <dt className="w-32 shrink-0 text-fg-subtle">Backend canister</dt>
          <dd className="flex min-w-0 items-center gap-1 font-mono text-xs">
            <span className="truncate">{api.canisterId}</span>
            <CopyButton text={api.canisterId} label="Copy canister id" />
          </dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <a
          href={`${REPO}/blob/main/docs/API.md`}
          target="_blank"
          rel="noreferrer noopener"
          className={buttonClass()}
        >
          <BookOpen className="size-3.5" /> API docs
        </a>
        <a href={REPO} target="_blank" rel="noreferrer noopener" className={buttonClass()}>
          <GitHubMark /> GitHub
        </a>
      </div>
    </Section>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}
