import { Check, Eye, EyeOff, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { useArchiveProject, useDeleteProject, useLatestFeedback, useProjects, useResetLimits, useRotateKey } from "../api/queries";
import type { Project } from "../api/types";
import { MobileBar } from "../components/AppShell";
import { ButtonPreview, type Shape } from "../components/ButtonPreview";
import { ProjectDot, displayName } from "../components/domain";
import { Integration } from "../components/Integration";
import { ProjectDialog } from "../components/ProjectDialog";
import { Button, Card, ConfirmDialog, EmptyState, IconButton, Input, Skeleton } from "../components/ui";
import { useCopy } from "../lib/clipboard";
import { cn } from "../lib/cn";
import { PROJECT_HEX } from "../lib/color";
import { useApi } from "../lib/session";
import { ago, timeOfDay } from "../lib/time";

export function ProjectDetailPage() {
  const { projectId } = useParams();
  const projects = useProjects(projectId);
  const p = projects.data?.find((x) => x.id === projectId);
  const navigate = useNavigate();

  if (projects.isPending) {
    return (
      <Shell title="Project">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="mt-6 h-5 w-80" />
        <Skeleton className="mt-4 h-72 w-full rounded-xl" />
      </Shell>
    );
  }
  if (!p) {
    return (
      <Shell title="Project">
        <Card>
          <EmptyState
            title="Project not found"
            action={<Button onClick={() => navigate("/projects")}>All projects</Button>}
          >
            “{projectId}” doesn't exist or was deleted.
          </EmptyState>
        </Card>
      </Shell>
    );
  }
  return <ProjectView key={p.id} p={p} />;
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MobileBar title={title} />
      <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
        <div className="max-w-[1060px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </div>
      </div>
    </div>
  );
}

function ProjectView({ p }: { p: Project }) {
  const api = useApi();
  const [editing, setEditing] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const rotate = useRotateKey();
  const archive = useArchiveProject();
  const del = useDeleteProject();
  const navigate = useNavigate();
  const latest = useLatestFeedback(p);
  // Not stored: the preview only changes the snippet.
  const [color, setColor] = useState<string | null>(null);
  const [shape, setShape] = useState<Shape>("round");
  const look = { color: color ?? PROJECT_HEX[p.color] ?? PROJECT_HEX.slate, shape };
  const connected = p.lastFeedbackAt !== null;

  const toggleArchive = () =>
    archive.mutate(
      { id: p.id, archived: !p.archived },
      { onSuccess: (r) => toast.success(r.archived ? `${r.name} archived` : `${r.name} restored`) },
    );

  return (
    <Shell title={p.name}>
      <header className="flex flex-wrap items-start gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <h1 className="flex items-center gap-2.5 text-xl leading-7 font-[650] tracking-[-0.02em]">
            <ProjectDot color={p.color} size="size-3" />
            <span className="truncate">{p.name}</span>
          </h1>
          {p.description && <p className="mt-1 text-sm text-fg-muted [overflow-wrap:anywhere]">{p.description}</p>}
          <p className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg-muted tabular-nums">
            <Fact value={p.unreadCount} label={p.unreadCount === 1 ? "needs you" : "need you"} signal={p.unreadCount > 0} />
            <Fact value={p.waitingCount} label="waiting" />
            <Fact value={p.feedbackCount} label="total" />
            {p.lastFeedbackAt !== null && (
              <span>
                Last feedback <b className="font-semibold text-fg">{ago(p.lastFeedbackAt)}</b>
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          <Button onClick={() => setEditing(true)}>Edit</Button>
          <Button variant="primary" onClick={() => navigate(`/?project=${encodeURIComponent(p.id)}`)}>
            Open inbox
          </Button>
        </div>
      </header>

      {p.archived ? (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-note-line bg-note px-4 py-3 text-sm">
          <span className="min-w-0 flex-1">This project is archived. It does not accept new feedback.</span>
          <Button loading={archive.isPending} onClick={toggleArchive}>
            Restore
          </Button>
        </div>
      ) : (
        <>
          <Limits p={p} />
          <div className="mt-8 grid items-start gap-8 min-[1180px]:grid-cols-[minmax(0,1fr)_300px]">
            <ol className="min-w-0">
              <Step n={1} title="Copy the key" done={connected}>
                <p className="text-sm text-fg-muted">This key can only create feedback. It is safe in client code.</p>
                <ApiKey value={p.apiKey} />
                <p className="mt-2 text-xs text-fg-muted [overflow-wrap:anywhere]">
                  {p.allowedOrigins.length === 0
                    ? "Accepted from each origin. "
                    : `Browsers only from ${p.allowedOrigins.join(", ")}. Native apps are always allowed. `}
                  <button type="button" className="font-medium text-fg underline underline-offset-[3px]" onClick={() => setEditing(true)}>
                    {p.allowedOrigins.length === 0 ? "Limit the origins" : "Change the origins"}
                  </button>
                </p>
              </Step>
              <Step n={2} title="Add the feedback dot" done={connected}>
                <p className="mb-3 text-sm text-fg-muted">The snippet has your key, your endpoint and the color that you select.</p>
                <Integration project={p} canisterId={api.canisterId} look={look} />
              </Step>
              <Step n={3} title="Check the connection" done={connected}>
                <p className="text-sm text-fg-muted [overflow-wrap:anywhere]" role="status">
                  {!connected ? (
                    "No feedback yet. Send a test message from your app."
                  ) : latest.data ? (
                    <Received at={latest.data.createdAt} meta={latest.data.metadata} name={displayName(latest.data.name, latest.data.email)} />
                  ) : latest.isError ? (
                    "Could not check the connection."
                  ) : (
                    "Checking…"
                  )}
                </p>
              </Step>
            </ol>
            <ButtonPreview projectColor={p.color} color={look.color} shape={shape} onColor={setColor} onShape={setShape} />
          </div>
        </>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <p className="mr-auto text-sm text-fg-muted max-sm:basis-full">Danger zone. Each action asks you to confirm.</p>
        <Button onClick={() => setRotating(true)}>Rotate key</Button>
        {!p.archived && <Button onClick={() => setArchiving(true)}>Archive</Button>}
        <Button variant="danger-ghost" className="border border-line-strong" onClick={() => setDeleting(true)}>
          Delete project
        </Button>
      </div>

      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={`Archive ${p.name}?`}
        description="It stops accepting new feedback. You can restore it."
        confirmLabel="Archive"
        loading={archive.isPending}
        onConfirm={() => {
          toggleArchive();
          setArchiving(false);
        }}
      />
      <ProjectDialog open={editing} onOpenChange={setEditing} project={p} onSaved={() => toast.success("Project saved")} />
      <ConfirmDialog
        open={rotating}
        onOpenChange={setRotating}
        title="Rotate API key?"
        description="A new key is generated and the current one stops working immediately. Apps still shipping the old key will fail to submit feedback until you update them."
        confirmLabel="Rotate key"
        destructive
        loading={rotate.isPending}
        onConfirm={() =>
          rotate.mutate(p.id, {
            onSuccess: () => {
              setRotating(false);
              toast.success("API key rotated", { description: "Update your apps with the new key." });
            },
          })
        }
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={(o) => {
          setDeleting(o);
          if (!o) setConfirmText("");
        }}
        title={`Delete ${p.name}?`}
        description={
          p.feedbackCount === 0
            ? "The project has no feedback. You cannot undo this."
            : `This deletes ${p.feedbackCount} feedback ${p.feedbackCount === 1 ? "item with its" : "items with their"} threads and notes. You cannot undo this.`
        }
        confirmLabel="Delete project"
        destructive
        loading={del.isPending}
        confirmDisabled={confirmText !== p.id}
        onConfirm={() =>
          del.mutate(p.id, {
            onSuccess: () => {
              toast.success(`${p.name} deleted`);
              navigate("/projects");
            },
          })
        }
      >
        <label htmlFor="confirm-id" className="text-sm text-fg-muted">
          Type <code className="rounded bg-surface-3 px-1 py-0.5 font-mono text-xs text-fg">{p.id}</code> to confirm
        </label>
        <Input
          id="confirm-id"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          look="code"
          className="mt-2"
          onKeyDown={(e) => {
            if (e.key === "Enter" && confirmText === p.id) del.mutate(p.id, { onSuccess: () => navigate("/projects") });
          }}
        />
      </ConfirmDialog>
    </Shell>
  );
}

/** Shows only on a day when the rate limits rejected something, or when the day is full. */
function Limits({ p }: { p: Project }) {
  const reset = useResetLimits();
  // `limitedUntil` covers only the limit for the day, so the page does not know if the other limits are over.
  const { rejectedToday: rejected, limitedUntil: until, lastFeedbackAt: last } = p;
  if (!rejected && until === null) return null;
  const requests = `${rejected} ${rejected === 1 ? "request" : "requests"}`;
  return (
    <div
      className={cn(
        "mt-6 flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 text-sm",
        until === null ? "border-line bg-surface-2" : "border-note-line bg-note",
      )}
    >
      <p className="min-w-0 flex-1 tabular-nums max-sm:basis-full" role="status">
        {until === null ? (
          <>
            The rate limits rejected {requests} today. {last !== null && `The last feedback arrived ${ago(last)}. `}The project is below
            its limit for the day.
          </>
        ) : (
          <>
            <b className="font-semibold">Rate limited.</b> The project received {p.submissionsToday} submissions today, the maximum.{" "}
            {rejected > 0 && `It rejected ${requests}. `}It accepts feedback again at {timeOfDay(until)}.
          </>
        )}
      </p>
      <Button
        className="max-sm:w-full"
        loading={reset.isPending}
        onClick={() => reset.mutate(p.id, { onSuccess: () => toast.success("Limits reset") })}
      >
        Reset limits
      </Button>
    </div>
  );
}

function Fact({ value, label, signal }: { value: ReactNode; label: string; signal?: boolean }) {
  return (
    <span className={cn(signal && "text-signal-text")}>
      <b className={cn("font-semibold", !signal && "text-fg")}>{value}</b> {label}
    </span>
  );
}

function Received({ at, meta, name }: { at: number; meta: [string, string][]; name: string }) {
  const get = (key: string) => meta.find(([k]) => k === key)?.[1];
  const app = get("appVersion");
  const details = [get("os"), app && `app ${app}`, `from ${name}`].filter(Boolean).join(", ");
  return (
    <>
      Agora received feedback {ago(at)}: {details}.
    </>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <li className="flex gap-3.5 border-t border-line py-4">
      <span
        className={cn(
          "flex size-[22px] shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          done ? "bg-fg text-bg" : "border border-line-strong text-fg-muted",
        )}
        aria-hidden
      >
        {done ? <Check className="size-3.5" /> : n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm leading-[22px] font-semibold">
          <span className="sr-only">Step {n}: </span>
          {title}
          {done && <span className="sr-only"> (complete)</span>}
        </h2>
        <div className="mt-0.5">{children}</div>
      </div>
    </li>
  );
}

function ApiKey({ value }: { value: string }) {
  const [shown, setShown] = useState(false);
  const [copied, copy] = useCopy();
  const masked = value.slice(0, 8) + "•".repeat(Math.max(8, value.length - 12)) + value.slice(-4);
  return (
    <div className="mt-2.5 flex min-h-8 items-center gap-1 rounded-lg border border-line-strong bg-surface pr-1 pl-2.5">
      <code className="min-w-0 flex-1 truncate font-mono text-xs" aria-label={shown ? "API key" : "API key (hidden)"}>
        {shown ? value : masked}
      </code>
      <IconButton label={shown ? "Hide key" : "Show key"} onClick={() => setShown((s) => !s)}>
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </IconButton>
      <IconButton label="Copy key" tooltip={copied ? "Copied!" : "Copy key"} onClick={() => copy(value, "API key copied")}>
        {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
      </IconButton>
    </div>
  );
}
