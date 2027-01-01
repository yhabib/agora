import { Link, useLocation } from "react-router";
import { useLongestWaiting, useStats } from "../../api/queries";
import type { Project } from "../../api/types";
import { cn } from "../../lib/cn";
import { dayLabel, duration } from "../../lib/time";
import { ProjectDot, displayName } from "../domain";
import { Kbd, Skeleton, Tooltip } from "../ui";
import { FirstStep } from "./FirstStep";

const DAY = 86_400_000;
const KEYS: Array<[string[], string]> = [
  [["J", "K"], "move"],
  [["↵"], "open"],
  [["R"], "reply"],
  [["E"], "handled"],
  [["?"], "all keys"],
];

/** Fills the thread area while no thread is open. `projects` is undefined until the list loads. */
export function Summary({ projects }: { projects: Project[] | undefined }) {
  const stats = useStats();
  const n = stats.data?.unread;

  if (stats.data?.total === 0)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
        <div className="max-w-[656px] px-6 py-10 lg:px-12">
          {projects ? <FirstStep projects={projects} large /> : <Skeleton className="h-9 w-48" />}
        </div>
      </div>
    );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-surface">
      <div className="flex max-w-[656px] flex-col gap-8 px-6 py-10 lg:px-12">
        <div>
          {n === undefined ? (
            <Skeleton className="h-9 w-48" />
          ) : (
            <h2 className="text-[32px] leading-9 font-[650] tracking-[-0.03em] tabular-nums">
              {n === 0 ? (
                "Nothing needs you."
              ) : (
                <>
                  <span className="text-signal-text">{n}</span> {n === 1 ? "needs" : "need"} you
                </>
              )}
            </h2>
          )}
          {!!n && <LongestWait />}
        </div>
        <ProjectTable projects={projects ?? []} />
        {stats.data && <DailyBars daily={stats.data.daily} at={stats.dataUpdatedAt} />}
        {stats.data && (
          <div className="flex flex-wrap gap-x-[18px] gap-y-1.5 text-xs text-fg-muted pointer-coarse:hidden">
            {KEYS.map(([keys, label]) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
                {label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LongestWait() {
  const { search } = useLocation();
  const item = useLongestWaiting().data;
  if (!item) return null;
  return (
    <p className="mt-2 text-base text-fg-muted [overflow-wrap:anywhere]">
      {displayName(item.name, item.email)} waits the longest: “{item.title}”, {duration(Math.max(item.lastActivityAt, item.createdAt))}.{" "}
      <Link to={{ pathname: `/inbox/${item.id}`, search }} className="font-semibold text-fg underline underline-offset-[3px]">
        Open it
      </Link>
    </p>
  );
}

function ProjectTable({ projects }: { projects: Project[] }) {
  if (projects.length === 0) return null;
  const sorted = [...projects].sort((a, b) => Number(a.archived) - Number(b.archived));
  const cell = (value: number, signal?: boolean) => (
    <td className={cn("py-2 pl-4 text-right tabular-nums", value === 0 ? "text-fg-subtle" : signal && "font-[650] text-signal-text")}>
      {value}
    </td>
  );

  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="text-xs text-fg-subtle">
          <th className="pb-2 text-left font-medium">Project</th>
          <th className="pb-2 pl-4 text-right font-medium whitespace-nowrap">Needs you</th>
          <th className="pb-2 pl-4 text-right font-medium whitespace-nowrap">Waiting</th>
          <th className="pb-2 pl-4 text-right font-medium whitespace-nowrap">Closed</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((p) => {
          return (
            <tr key={p.id} className="relative border-t border-line hover:bg-hover">
              <td className="w-full max-w-0 py-2 font-medium">
                {/* The link covers the row. */}
                <Link
                  to={`/?project=${encodeURIComponent(p.id)}`}
                  className={cn("flex items-center gap-2 after:absolute after:inset-0", p.archived && "text-fg-subtle")}
                >
                  <ProjectDot color={p.color} className={p.archived ? "opacity-50" : undefined} />
                  <span className="truncate">{p.name}</span>
                </Link>
              </td>
              {cell(p.unreadCount, true)}
              {cell(p.waitingCount)}
              {cell(p.feedbackCount - p.openCount)}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function DailyBars({ daily, at }: { daily: number[]; at: number }) {
  // The backend buckets by UTC day, oldest first; the last one is today.
  const today = Math.floor(at / DAY) * DAY;
  const days = daily.map((count, i) => ({ count, date: today - (daily.length - 1 - i) * DAY }));
  const max = Math.max(1, ...daily);
  const week = daily.slice(-7).reduce((a, b) => a + b, 0);

  return (
    <figure className="m-0">
      <figcaption className="mb-2.5 flex justify-between gap-4 text-sm">
        <span className="font-semibold">New feedback each day</span>
        <span className="text-fg-muted tabular-nums">{week} in the last 7 days</span>
      </figcaption>
      <div className="flex h-[72px] items-end gap-1.5" aria-hidden>
        {days.map((d, i) => (
          <Tooltip key={d.date} content={`${dayLabel(d.date)}: ${d.count}`}>
            {/* The full height is the target, so an empty day has a tooltip too. */}
            <div className="flex h-full flex-1 items-end">
              <div
                className={cn("min-h-0.5 w-full rounded-t-sm", i === days.length - 1 ? "bg-fg" : "bg-surface-3")}
                style={{ height: `${(d.count / max) * 100}%` }}
              />
            </div>
          </Tooltip>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-fg-subtle" aria-hidden>
        <span>{dayLabel(days[0].date)}</span>
        <span>{dayLabel(days[Math.floor(days.length / 2)].date)}</span>
        <span>Today</span>
      </div>
      {/* Firefox does not clip the caption of a table that is `sr-only`. */}
      <div className="sr-only">
        <table>
          <caption>New feedback each day</caption>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row">{dayLabel(d.date)}</th>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
