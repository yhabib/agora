import { Plus } from "lucide-react";
import { Link } from "react-router";
import type { Project } from "../../api/types";
import { EmptyState, buttonClass } from "../ui";

/** The next step of an install with no feedback. `large`: in the thread area, not in the list. */
export function FirstStep({ projects, large }: { projects: Project[]; large?: boolean }) {
  const active = projects.filter((p) => !p.archived);
  const only = active.length === 1 ? active[0] : null;
  const title = "No feedback yet.";
  const text =
    projects.length === 0
      ? "Create a project for your app. Its page has the key and the code for the app."
      : `Add the dot to ${only ? only.name : "your app"}, then send a test message. The project page has the code.`;
  const action =
    projects.length === 0 ? (
      <Link to="/projects?new=1" className={buttonClass("primary")}>
        <Plus className="size-4" /> Create your first project
      </Link>
    ) : (
      <Link to={only ? `/projects/${encodeURIComponent(only.id)}` : "/projects"} className={buttonClass("primary")}>
        {only ? "Open the project page" : "Go to projects"}
      </Link>
    );

  if (!large)
    return (
      <EmptyState title={title} action={action}>
        <p className="[overflow-wrap:anywhere]">{text}</p>
      </EmptyState>
    );
  return (
    <div>
      <h2 className="text-[32px] leading-9 font-[650] tracking-[-0.03em]">{title}</h2>
      <p className="mt-2 mb-5 text-base text-fg-muted [overflow-wrap:anywhere]">{text}</p>
      {action}
    </div>
  );
}
