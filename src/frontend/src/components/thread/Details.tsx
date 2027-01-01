import type { ReactNode } from "react";
import { OPEN_STATUSES, type Feedback } from "../../api/types";
import { mailto } from "../../lib/links";
import { absolute, ago, shortAgo } from "../../lib/time";
import { Avatar, displayName } from "../domain";
import { CopyButton, Skeleton, TOUCH_AREA } from "../ui";
import { unanswered } from "./Timeline";

const KNOWN: Record<string, string> = { appVersion: "App", device: "Device", os: "OS", locale: "Locale" };
const OTHER: Record<string, string> = {
  platform: "Platform",
  browser: "Browser",
  url: "URL",
  timezone: "Time zone",
  viewport: "Viewport",
  display: "Display",
  screen: "Screen",
  build: "Build",
  bundleId: "Bundle ID",
};
const PLATFORM: Record<string, string> = { ios: "iOS", macos: "macOS", web: "Web", android: "Android", ipados: "iPadOS" };

/** Metadata keys come from client apps, so "constructor" must not read the prototype. */
const own = (map: Record<string, string>, key: string) => (Object.hasOwn(map, key) ? map[key] : undefined);

export function Details({ f, loading }: { f: Feedback; loading: boolean }) {
  const meta = new Map(f.metadata);
  const rows: Array<[string, string]> = [
    ...Object.keys(KNOWN).flatMap((k): Array<[string, string]> => (meta.has(k) ? [[k, meta.get(k)!]] : [])),
    ...(f.userId ? ([["userId", f.userId]] as Array<[string, string]>) : []),
    // The line "About" above the message shows `about` and `aboutIn`.
    ...f.metadata.filter(([k]) => !Object.hasOwn(KNOWN, k) && !(meta.get("about") && (k === "about" || k === "aboutIn"))),
  ];
  const waitsForYou = f.unread;
  const since = waitsForYou ? (unanswered(f)?.at ?? f.lastActivityAt) : f.lastActivityAt;

  return (
    // The rail cuts a long value, and its tooltip has the full text. The popover shows the full value.
    <div className="space-y-5 text-sm [overflow-wrap:anywhere]">
      <Section title="From">
        <div className="group flex items-center gap-2.5">
          <Avatar name={f.name} email={f.email} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="min-[1180px]:truncate font-semibold" title={displayName(f.name, f.email)}>
              {f.name ?? (f.email ? f.email.split("@")[0] : "Anonymous")}
            </div>
            {f.email ? (
              <a href={mailto(f.email)} className="relative block text-xs text-fg-muted hover:underline max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-3.5 min-[1180px]:truncate" title={f.email}>
                {f.email}
              </a>
            ) : (
              <div className="text-xs text-fg-subtle">No email</div>
            )}
          </div>
          {f.email && (
            <CopyButton
              text={f.email}
              label="Copy email"
              className={`opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 ${TOUCH_AREA}`}
            />
          )}
        </div>
      </Section>

      {(loading || rows.length > 0) && (
        <Section title="Device">
          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-3.5 w-3/5" />
            </div>
          ) : (
            <Rows>
              {rows.map(([k, v]) => (
                <Row key={k} label={own(KNOWN, k) ?? (k === "userId" ? "User ID" : (own(OTHER, k) ?? k))} title={v}>
                  {k === "url" && /^https?:\/\//.test(v) ? (
                    <a href={v} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2 max-md:-my-3 max-md:block max-md:py-3">
                      {v.replace(/^https?:\/\//, "")}
                    </a>
                  ) : k === "userId" ? (
                    <span className="font-mono text-xs">{v}</span>
                  ) : k === "platform" ? (
                    (own(PLATFORM, v.toLowerCase()) ?? v)
                  ) : (
                    v
                  )}
                </Row>
              ))}
            </Rows>
          )}
        </Section>
      )}

      <Section title="Thread">
        <Rows>
          <Row label="Sent" title={absolute(f.createdAt)}>
            {ago(f.createdAt)}
          </Row>
          {!loading && (
            <Row label="Messages">
              {1 + f.messages.length}
              {f.notes.length > 0 && `, ${f.notes.length} ${f.notes.length === 1 ? "note" : "notes"}`}
            </Row>
          )}
          {(waitsForYou || OPEN_STATUSES.includes(f.status)) && (
            <Row label="Waits for" title={absolute(since)}>
              <span className={waitsForYou ? "font-semibold text-signal-text" : undefined}>
                {waitsForYou ? "you" : "the user"}, {shortAgo(since)}
              </span>
            </Row>
          )}
        </Rows>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xs font-semibold text-fg-muted">{title}</h2>
      {children}
    </section>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[68px_minmax(0,1fr)] gap-x-2 gap-y-1.5">{children}</dl>;
}

function Row({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-fg-subtle min-[1180px]:truncate" title={label}>
        {label}
      </dt>
      <dd className="text-fg min-[1180px]:truncate" title={title}>
        {children}
      </dd>
    </>
  );
}
