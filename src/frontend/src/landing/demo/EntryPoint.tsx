import { useEffect, useRef, type ReactNode } from "react";
import { MarkGlyph } from "../../components/MarkGlyph";
import { cn } from "../../lib/cn";

interface Props {
  team: string;
  /** The count of new replies. */
  unread: number;
  /** The text of a new reply, for the tab. */
  reply: string | null;
  /** The reply did not show yet: the dot comes out of the edge, then the tab comes out of the dot. */
  arrives: boolean;
  /** The first meeting. */
  intro: boolean;
  introEnters?: boolean;
  /** The guide asks for a press on the mark. */
  asked: boolean;
  onOpen(): void;
  onOpenReply(): void;
  onArrived(): void;
}

/**
 * The edge mark of a sample app, and the tab next to it (`docs/DOT.md`). This is the only file of the
 * landing page that draws it for a user to press. The sizes and the motion are in `src/index.css`, in the part "Landing".
 */
export function EntryPoint({ team, unread, reply, arrives, intro, introEnters, asked, onOpen, onOpenReply, onArrived }: Props) {
  // The tab is the last part that moves. Without a tab it is the dot.
  const onEnd = arrives ? onArrived : undefined;
  const mark = useRef<HTMLButtonElement>(null);

  // The visitor must see the mark when a reply arrives, and when the guide names it.
  const needed = asked || arrives;
  useEffect(() => {
    if (!needed || !mark.current) return;
    const { top, bottom } = mark.current.getBoundingClientRect();
    // 72 px is the height of the header (`scroll-padding-top` in `src/index.css`).
    if (top >= 72 && bottom <= window.innerHeight) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    // The full stage moves, so the guide above the phone stays on the screen too.
    mark.current.closest("[data-ready]")?.scrollIntoView({ block: "nearest", behavior });
  }, [needed]);

  return (
    <>
      <button
        ref={mark}
        type="button"
        data-focus="entry"
        aria-expanded={false}
        aria-label={unread > 0 ? `Feedback, ${unread} new ${unread === 1 ? "reply" : "replies"}` : "Feedback"}
        onClick={onOpen}
        className={cn("lp-edge", intro && "lp-near")}
      >
        {(unread === 0 || arrives) && <span className={cn("lp-half", unread > 0 && "lp-out")} />}
        {unread > 0 && <span onAnimationEnd={reply === null ? onEnd : undefined} className={cn("lp-reply", arrives && "lp-orange")} />}
        <span className="lp-disc">
          <MarkGlyph className="size-5" />
          {unread > 0 && <ReplyBadge className="absolute -top-1 -right-1">{unread}</ReplyBadge>}
        </span>
      </button>
      {reply !== null ? (
        <div role="status" className="lp-tabs">
          <button type="button" onClick={onOpenReply} onAnimationEnd={onEnd} className={cn(arrives && "lp-tab")}>
            <b>{team} replied</b>
            <span>{reply}</span>
          </button>
        </div>
      ) : (
        intro && (
          <div className="lp-tabs lp-intro">
            <button type="button" onClick={onOpen} className={cn(introEnters && "lp-tab")}>
              <b>Problem or idea?</b>
              <span>
                <Press /> the dot at this edge. It is on each screen.
              </span>
            </button>
          </div>
        )
      )}
    </>
  );
}

/** The word for a press: "Click" with a mouse, "Tap" on a touch screen. */
export function Press() {
  return (
    <>
      <i className="hidden not-italic pointer-fine:inline">Click</i>
      <i className="not-italic pointer-fine:hidden">Tap</i>
    </>
  );
}

/** The count of new replies. The color is the same in the two themes, and an app cannot change it. */
export function ReplyBadge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block h-[18px] min-w-[18px] rounded-[9px] bg-[#C2410C] px-[5px] text-center text-[11px] leading-[18px] font-bold text-white tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A new reply, on a tab. */
export function ReplyDot({ enters }: { enters: boolean }) {
  return <span aria-hidden className={cn("size-2 shrink-0 rounded-full bg-[#C2410C]", enters && "lp-badge")} />;
}
