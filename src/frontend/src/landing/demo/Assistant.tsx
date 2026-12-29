import { Check } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { KindIcon, ProjectDot } from "../../components/domain";
import { cn } from "../../lib/cn";
import { APPS, QUESTIONS, type Question } from "./data";
import { getsDot } from "./guide";
import type { Send } from "./model";
import { SmallButton } from "./SmallButton";
import { cardOf, needs, openCards, threadOf, type Assistant as Request, type Demo, type Thread } from "./state";

interface Props {
  demo: Demo;
  send: Send;
  /** Reads the screen in an event handler. */
  screen: () => { narrow: boolean };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const needYou = (n: number) => `${plural(n, "thread")} ${n === 1 ? "needs" : "need"} you`;

/**
 * The assistant of the owner, in its own app. It is not a part of Agora, and each answer is scripted. The pane says
 * so at each moment: it has the tag "Scripted demo", no text field for a request, and no delay.
 */
export function Assistant({ demo, send, screen }: Props) {
  const { ai } = demo;
  const scroll = useRef<HTMLDivElement>(null);
  const request = ai?.n;
  // A new answer starts at its top.
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [request]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-line px-4 py-2 text-sm text-fg-muted">
        <b className="text-[15px] font-semibold text-fg">Your assistant</b>
        <span className="max-lg:order-1 max-lg:w-full">in its own app, through ICP MCP</span>
        <span className="ml-auto rounded-full border border-line-strong px-2 py-px text-xs leading-[18px] font-medium whitespace-nowrap">Scripted demo</span>
      </div>
      <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 max-md:p-3">
        {ai ? (
          <div key={ai.n} className={cn("mx-auto flex max-w-[560px] flex-col gap-3 max-md:gap-2", demo.motion.answer && "lp-set")}>
            <div className="flex flex-col items-end gap-1">
              {/* On a phone the first draft and its buttons must fit in the pane, so the request, the calls and the answer are short. */}
              <span className="text-xs font-semibold max-md:sr-only">You</span>
              <p className="rounded-xl border border-line-strong bg-surface px-3 py-2 text-base text-balance max-md:py-1.5 max-md:text-sm">{QUESTIONS[ai.q]}</p>
            </div>
            <ul aria-label="Calls to Agora" className="rounded-[8px] border border-dashed border-line-strong px-3 py-2 text-xs leading-5 text-fg-subtle max-md:py-1.5 max-md:leading-[18px]">
              {ai.calls.map(([call, result]) => (
                <li key={call} className="flex flex-wrap gap-x-2 max-lg:block max-lg:truncate">
                  <code className="font-mono text-fg max-lg:mr-2">{call}</code>→ {result}
                </li>
              ))}
            </ul>
            <Answer ai={ai} demo={demo} send={send} screen={screen} />
          </div>
        ) : (
          <div className="mx-auto flex min-h-full max-w-[560px] flex-col justify-center gap-2 text-[15px] leading-6 text-pretty text-fg-muted">
            <p>
              <b className="font-semibold text-fg">Your assistant is in its own app, not in Agora.</b> It signs in as you, and it reaches Agora through a
              connector, ICP MCP.
            </p>
            <p>On this page its answers are scripted. No AI runs here. Press a request.</p>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-line bg-surface px-4 py-2.5 max-lg:flex-nowrap max-md:px-3">
        <span className="text-xs font-medium text-fg-subtle max-lg:hidden">Ask</span>
        {(Object.keys(QUESTIONS) as Question[]).map((q) => (
          <button
            key={q}
            type="button"
            data-focus={`ask-${q}`}
            onClick={() => send({ type: "ask", q })}
            className="press min-h-8 rounded-full border border-line-strong bg-surface px-3 text-sm font-medium text-balance max-md:px-2.5 max-md:text-xs hover:bg-surface-2 focus-visible:rounded-full max-lg:py-1 max-lg:leading-4 max-lg:first-of-type:shrink-0 max-md:min-h-11"
          >
            “{QUESTIONS[q]}”
          </button>
        ))}
      </div>
    </div>
  );
}

function Answer({ ai, demo, send, screen }: Props & { ai: Request }) {
  const threads = ai.ids.map((id) => threadOf(demo, id));
  if (!threads.length) return <p className="text-base">Nothing needs you. I sent nothing.</p>;

  if (ai.q === "needs")
    return (
      <div className="flex flex-col gap-2 text-base">
        <p>
          {needYou(threads.length)}, in {plural(new Set(threads.map((t) => t.app)).size, "app")}.{threads.length > 1 && " The oldest is first."}
        </p>
        <ul className="grid gap-2">
          {threads.map((t) => (
            <li key={t.id} className="rounded-xl border border-line bg-surface p-3">
              <CardHead t={t}>{t.unread ? t.at : "answered"}</CardHead>
              <p className="mt-1 flex items-start gap-1.5 font-medium [overflow-wrap:anywhere]">
                <KindIcon kind={t.kind} className="mt-1 text-fg-subtle" />
                {t.title}
              </p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-fg-muted">I changed nothing.</p>
      </div>
    );

  const sent = threads.filter((t) => cardOf(demo, t.id) === "sent").length;
  const left = needs(demo).length;
  return (
    <div className="flex flex-col gap-2 text-base">
      <p className="text-balance max-md:text-sm">
        {threads.length === 1 ? "Here is 1 draft." : `Here are ${threads.length} drafts.`} I send nothing before you say yes.
      </p>
      <ul className="grid gap-2">
        {threads.map((t) => (
          <DraftCard key={t.id} t={t} demo={demo} send={send} screen={screen} />
        ))}
      </ul>
      {!openCards(demo).length && (
        <p className="text-sm text-fg-muted">
          {sent} sent, {threads.length - sent} not sent. {left ? `${needYou(left)}.` : "Nothing needs you."}
        </p>
      )}
    </div>
  );
}

function CardHead({ t, children }: { t: Thread; children?: ReactNode }) {
  const app = APPS[t.app];
  return (
    <div className="flex items-center gap-1.5 text-xs leading-[18px] text-fg-muted">
      <ProjectDot color={app.dot} size="size-1.5" />
      <b className="font-semibold text-fg">{app.name}</b>
      {app.fullName}
      <span className={cn("text-fg-subtle", !children && "ml-auto")}>#{t.id}</span>
      {children && <span className="ml-auto text-fg-subtle tabular-nums">{children}</span>}
    </div>
  );
}

function DraftCard({ t, demo, send, screen }: Props & { t: Thread }) {
  const { id } = t;
  const app = APPS[t.app];
  const card = cardOf(demo, id);
  const open = card === "draft" || card === "edit";
  const approve = () => send({ type: "approve", id, narrow: screen().narrow });
  return (
    <li className={cn("rounded-xl border bg-surface p-3", open ? "border-line-strong" : "border-line")}>
      <CardHead t={t} />
      <p className="mt-1 text-sm text-fg-muted [overflow-wrap:anywhere]">“{t.title}”{t.about && ` About: ${t.about.about}.`}</p>
      {(card === "draft" || card === "sent") && (
        <p className={cn("mt-2 text-base whitespace-pre-wrap [overflow-wrap:anywhere]", card === "sent" && "text-fg-muted")}>
          {card === "sent" ? demo.ai?.sent[id] : t.draft}
        </p>
      )}
      {card === "edit" && (
        <textarea
          data-focus={`draft-${id}`}
          aria-label={`Draft reply to ${app.user}`}
          maxLength={280}
          value={t.draft}
          onChange={(e) => send({ type: "draft", id, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
            e.preventDefault();
            approve();
          }}
          className="mt-2 block h-[76px] w-full resize-none rounded-[8px] border border-control bg-surface px-2.5 py-2 text-base leading-[21px] focus-visible:-outline-offset-1 max-md:text-[16px]"
        />
      )}
      {open ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <SmallButton primary data-focus={`approve-${id}`} disabled={!t.draft.trim()} onClick={approve}>
            Approve and send
          </SmallButton>
          {card === "draft" && <SmallButton onClick={() => send({ type: "editDraft", id })}>Edit</SmallButton>}
          <SmallButton onClick={() => send({ type: "skip", id })}>Skip</SmallButton>
          <span className="ml-auto text-xs font-semibold text-signal-text">Needs your approval</span>
        </div>
      ) : (
        <p role="status" className={cn("mt-2 text-sm text-fg-muted", demo.motion.card === id && "lp-fade")}>
          {card === "sent" && (
            <>
              <Check className="mr-1.5 inline size-3.5 align-[-2px] text-ok" strokeWidth={2.5} aria-hidden />
              Sent with <code className="font-mono text-xs text-fg">reply({id}, …)</code>. {getsDot(t.app)}
            </>
          )}
          {card === "skipped" && "Skipped. Nothing was sent. The thread still needs you."}
          {card === "inbox" && "You answered this thread in the inbox."}
        </p>
      )}
    </li>
  );
}
