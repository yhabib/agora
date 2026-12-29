import { ProjectDot } from "../components/domain";
import { cn } from "../lib/cn";
import { readDevice } from "./demo";
import { APP_IDS, APPS } from "./demo/data";
import { ReplyDot } from "./demo/EntryPoint";
import { onAppKey } from "./demo/keys";
import { unseen, type Demo, type Send } from "./demo/model";
import { Phone } from "./demo/SampleApps";

/** The side of the user: the tabs of the sample apps, and the phone. */
export function AppPane({ demo, send, inView }: { demo: Demo; send: Send; inView: boolean }) {
  return (
    <div className="flex h-full min-w-0 flex-col" onKeyDown={(e) => onAppKey(e, demo, send, readDevice)}>
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line px-4 text-xs font-medium text-fg-muted max-lg:px-3 max-md:h-13 max-md:px-2">
        <span className="mr-0.5 whitespace-nowrap max-lg:hidden">A user, in</span>
        <div role="tablist" aria-label="Sample app" className="flex gap-0.5 max-md:flex-1 max-md:gap-1">
          {APP_IDS.map((id) => {
            const selected = demo.app === id;
            const count = unseen(demo, id);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`demo-app-${id}`}
                aria-selected={selected}
                aria-controls="demo-phone"
                tabIndex={selected ? 0 : -1}
                onClick={() => send({ type: "app", app: id })}
                className={cn(
                  "flex h-6.5 items-center justify-center gap-1.5 rounded-lg px-2 whitespace-nowrap max-md:h-11 max-md:flex-1 max-md:px-1 max-md:text-sm",
                  selected ? "bg-surface-2 text-fg" : "hover:text-fg",
                )}
              >
                <ProjectDot color={APPS[id].dot} />
                {APPS[id].name}
                {count > 0 && (
                  <>
                    <ReplyDot enters={demo.motion.badge === id} />
                    <span className="sr-only">
                      , {count} new {count === 1 ? "reply" : "replies"}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div
        role="tabpanel"
        id="demo-phone"
        aria-labelledby={`demo-app-${demo.app}`}
        className={cn("flex min-h-0 flex-1 justify-center bg-bg p-4 max-lg:p-3 max-md:p-2", demo.motion.set && "lp-set")}
      >
        <Phone demo={demo} send={send} inView={inView} />
      </div>
    </div>
  );
}
