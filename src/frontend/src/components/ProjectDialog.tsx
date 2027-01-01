import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useCreateProject, useUpdateProject } from "../api/queries";
import { AgoraError, PROJECT_COLORS, errorMessage, type Project } from "../api/types";
import { cn } from "../lib/cn";
import { colorOf } from "./domain";
import { Button, Dialog, FieldError, IconButton, Input, Label, Textarea } from "./ui";

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

function validOrigin(o: string): boolean {
  try {
    const u = new URL(o);
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === o.replace(/\/$/, "");
  } catch {
    return false;
  }
}

export function ProjectDialog({
  open,
  onOpenChange,
  project,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project?: Project;
  onSaved?: (p: Project) => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={project ? "Edit project" : "New project"}
      description={project ? undefined : "Each app that sends feedback gets its own project and API key."}
      width="max-w-lg"
    >
      {/* Remount the form each time the dialog opens so it starts fresh. */}
      {open && <ProjectForm project={project} onDone={(p) => { onOpenChange(false); onSaved?.(p); }} onCancel={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function ProjectForm({
  project,
  onDone,
  onCancel,
}: {
  project?: Project;
  onDone: (p: Project) => void;
  onCancel: () => void;
}) {
  const editing = !!project;
  const [name, setName] = useState(project?.name ?? "");
  const [id, setId] = useState(project?.id ?? "");
  const [idTouched, setIdTouched] = useState(editing);
  const [description, setDescription] = useState(project?.description ?? "");
  const [color, setColor] = useState(project?.color ?? "indigo");
  const [origins, setOrigins] = useState<string[]>(project?.allowedOrigins ?? []);
  const [originDraft, setOriginDraft] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  /** The ID that the backend refused, because another project has it. */
  const [takenId, setTakenId] = useState<string | null>(null);
  const create = useCreateProject();
  const update = useUpdateProject();
  const pending = create.isPending || update.isPending;

  const effectiveId = idTouched ? id : slugify(name);
  const errors = {
    name: !name.trim() ? "Give the project a name." : null,
    id: editing ? null : !ID_RE.test(effectiveId) ? "2–40 characters: lowercase letters, digits and dashes." : null,
    origin: originDraft.trim() && !validOrigin(originDraft.trim()) ? "Use a full origin like https://app.example.com" : null,
  };

  const nameError = submitted ? errors.name : null;
  const idError =
    effectiveId !== "" && effectiveId === takenId
      ? "A project with this ID already exists. Use a different ID."
      : // The ID comes from the name, so an empty name has one error.
        submitted && (idTouched || !errors.name)
        ? errors.id
        : null;

  const addOrigin = () => {
    const o = originDraft.trim().replace(/\/$/, "");
    if (!o || !validOrigin(o)) return;
    if (!origins.includes(o)) setOrigins([...origins, o]);
    setOriginDraft("");
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setServerError(null);
    if (errors.name || errors.id) return;
    const allOrigins = originDraft.trim() && validOrigin(originDraft.trim()) ? [...new Set([...origins, originDraft.trim().replace(/\/$/, "")])] : origins;
    const input = { name: name.trim(), description: description.trim(), color, allowedOrigins: allOrigins };
    const opts = {
      onSuccess: (p: Project) => onDone(p),
      onError: (err: unknown) => {
        if (!editing && err instanceof AgoraError && err.code === "conflict") setTakenId(effectiveId);
        else setServerError(errorMessage(err));
      },
    };
    if (editing) update.mutate({ id: project.id, input }, opts);
    else create.mutate({ id: effectiveId, ...input }, opts);
  };

  return (
    <form onSubmit={submit} onChange={() => setServerError(null)} noValidate className="space-y-4">
      <div>
        <Label htmlFor="p-name">Name</Label>
        <Input
          id="p-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Gym Tracker"
          invalid={!!nameError}
          aria-invalid={!!nameError}
          maxLength={80}
        />
        <FieldError>{nameError}</FieldError>
      </div>
      <div>
        <Label htmlFor="p-id" hint={editing ? "Can't be changed" : "Used in URLs and the API"}>
          Project ID
        </Label>
        <Input
          id="p-id"
          value={effectiveId}
          disabled={editing}
          onChange={(e) => {
            setIdTouched(true);
            setId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
          }}
          placeholder="gym-tracker"
          look="code"
          invalid={!!idError}
          aria-invalid={!!idError}
        />
        <FieldError>{idError}</FieldError>
      </div>
      <div>
        <Label htmlFor="p-desc" hint="Optional">
          Description
        </Label>
        <Textarea
          id="p-desc"
          minRows={2}
          maxRows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What is this app?"
          maxLength={280}
        />
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Color</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Project color">
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              title={c}
              onClick={() => setColor(c)}
              className={cn(
                "press flex size-7 items-center justify-center rounded-full transition-shadow duration-150",
                color === c ? cn("ring-2 ring-offset-2 ring-offset-surface", colorOf(c).ring) : "hover:ring-2 hover:ring-line-strong hover:ring-offset-1 hover:ring-offset-surface",
              )}
            >
              <span className={cn("size-5 rounded-full", colorOf(c).dot)} />
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <Label htmlFor="p-origin" hint="Empty = any origin">
          Allowed origins
        </Label>
        {origins.length > 0 && (
          <ul className="mb-2 space-y-1">
            {origins.map((o) => (
              <li key={o} className="flex h-8 items-center gap-2 rounded-lg border border-line bg-surface-2 pr-1 pl-3">
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{o}</span>
                <IconButton
                  label={`Remove ${o}`}
                  size="xs"
                  tooltip={false}
                  onClick={() => {
                    setServerError(null);
                    setOrigins(origins.filter((x) => x !== o));
                  }}
                >
                  <X className="size-3.5" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <Input
            id="p-origin"
            value={originDraft}
            onChange={(e) => setOriginDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addOrigin();
              }
            }}
            placeholder="https://example.com"
            look="code"
            invalid={!!errors.origin}
          />
          <Button onClick={addOrigin} disabled={!originDraft.trim() || !!errors.origin} size="field">
            <Plus className="size-3.5" />
            Add
          </Button>
        </div>
        <FieldError>{errors.origin}</FieldError>
        <p className="mt-1.5 text-xs text-fg-subtle">
          Browsers sending from other origins are rejected. Native apps don't send an origin and are always allowed.
        </p>
      </div>
      {serverError && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {serverError}
        </p>
      )}
      <div className="-mx-5 -mb-5 flex justify-end gap-2 rounded-b-2xl border-t border-line bg-surface-2/60 px-5 py-3">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={pending}>
          {editing ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
