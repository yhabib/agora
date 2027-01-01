import { ChevronRight, FolderPlus, Plus, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useProjects } from "../api/queries";
import { errorMessage, type Project } from "../api/types";
import { MobileBar } from "../components/AppShell";
import { ProjectDot } from "../components/domain";
import { ProjectDialog } from "../components/ProjectDialog";
import { Button, Card, EmptyState, IconButton, Skeleton } from "../components/ui";
import { cn } from "../lib/cn";
import { ago } from "../lib/time";

export function ProjectsPage() {
  const projects = useProjects();
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const creating = sp.get("new") === "1";
  const setCreating = (v: boolean) =>
    setSp(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set("new", "1");
        else n.delete("new");
        return n;
      },
      { replace: true },
    );
  const [showArchived, setShowArchived] = useState(false);
  const list = projects.data ?? [];
  const active = list.filter((p) => !p.archived);
  const archived = list.filter((p) => p.archived);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MobileBar title="Projects">
        <IconButton label="New project" onClick={() => setCreating(true)} className="-mr-1.5 max-md:size-11">
          <Plus className="size-4" />
        </IconButton>
      </MobileBar>
      <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
        <div className="mx-auto max-w-[1120px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <header className="mb-6 flex items-end justify-between gap-4 max-md:hidden">
            <div>
              <h1 className="text-xl font-semibold tracking-[-0.01em]">Projects</h1>
              <p className="mt-0.5 text-sm text-fg-muted">One project per app. Each gets its own API key.</p>
            </div>
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus className="size-4" />
              New project
            </Button>
          </header>

          {projects.isPending ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12 rounded-lg" />
              ))}
            </div>
          ) : projects.isError ? (
            <Card>
              <EmptyState
                icon={<RefreshCw className="size-5" />}
                title="Couldn't load projects"
                action={<Button onClick={() => void projects.refetch()}>Try again</Button>}
              >
                {errorMessage(projects.error)}
              </EmptyState>
            </Card>
          ) : list.length === 0 ? (
            <Card>
              <EmptyState
                icon={<FolderPlus className="size-5" />}
                title="Create your first project"
                action={
                  <Button variant="primary" onClick={() => setCreating(true)}>
                    <Plus className="size-4" /> New project
                  </Button>
                }
              >
                A project gives an app its API key. Add the snippet to your app. Then the feedback arrives in your inbox.
              </EmptyState>
            </Card>
          ) : (
            <>
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-xs whitespace-nowrap text-fg-subtle">
                    <th className="pb-2 text-left font-medium">Project</th>
                    <th className="pb-2 pl-4 text-right font-medium">Needs you</th>
                    <th className="pb-2 pl-4 text-right font-medium max-sm:hidden">Waiting</th>
                    <th className="pb-2 pl-4 text-right font-medium max-sm:hidden">Total</th>
                    <th className="pb-2 pl-4 text-right font-medium">Last feedback</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((p) => (
                    <ProjectRow key={p.id} p={p} />
                  ))}
                  {archived.length > 0 && (
                    <tr>
                      <td colSpan={5} className="pt-6 pb-1">
                        <button
                          type="button"
                          onClick={() => setShowArchived((v) => !v)}
                          className="inline-flex min-h-7 items-center gap-1.5 text-sm font-medium text-fg-muted hover:text-fg max-md:min-h-11"
                          aria-expanded={showArchived}
                        >
                          <ChevronRight className={cn("size-3.5 transition-transform", showArchived && "rotate-90")} />
                          Archived {archived.length}
                        </button>
                      </td>
                    </tr>
                  )}
                  {showArchived && archived.map((p) => <ProjectRow key={p.id} p={p} />)}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
      <ProjectDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(p) => navigate(`/projects/${encodeURIComponent(p.id)}`)}
      />
    </div>
  );
}

function ProjectRow({ p }: { p: Project }) {
  const limited = p.limitedUntil !== null && !p.archived;
  const cell = (value: number, signal?: boolean, className?: string) => (
    <td
      className={cn(
        "py-2.5 pl-4 text-right tabular-nums",
        value === 0 ? "text-fg-subtle" : signal && "font-[650] text-signal-text",
        className,
      )}
    >
      {value}
    </td>
  );
  return (
    <tr className="relative border-b border-line hover:bg-hover">
      <td className="w-full max-w-0 py-2.5 pr-2">
        {/* The link covers the row. */}
        <Link to={`/projects/${encodeURIComponent(p.id)}`} className="block after:absolute after:inset-0">
          <span className="flex items-center gap-2 font-medium">
            <ProjectDot color={p.color} />
            <span className="truncate">{p.name}</span>
          </span>
          <span className="flex gap-2 pl-4 text-xs text-fg-subtle">
            <span className={cn("truncate font-mono", limited && "max-sm:hidden")}>{p.id}</span>
            {limited && <span className="shrink-0 font-medium text-note-fg">Rate limited</span>}
          </span>
        </Link>
      </td>
      {cell(p.unreadCount, true)}
      {cell(p.waitingCount, false, "max-sm:hidden")}
      {cell(p.feedbackCount, false, "max-sm:hidden")}
      <td className="py-2.5 pl-4 text-right whitespace-nowrap text-fg-muted">{p.lastFeedbackAt === null ? "None" : ago(p.lastFeedbackAt)}</td>
    </tr>
  );
}
