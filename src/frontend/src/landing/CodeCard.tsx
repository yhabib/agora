import { useState } from "react";
import { cn } from "../lib/cn";
import { onTabKey } from "./controls";

/** A line has 76 characters at most, so that it fits the card on desktop. */
const SNIPPETS = [
  {
    value: "http",
    label: "HTTP",
    caption: "Send feedback, read a thread, post a follow-up. JSON in, JSON out.",
    code: `curl 'https://<backend-canister-id>.icp.net/api/v1/feedback?key=agp_…' \\
  -X POST -H 'Content-Type: application/json' \\
  -d '{ "kind": "bug", "message": "The timer resets" }'

# 201 { "id": 42, "token": "agt_…", "status": "new",
#       "createdAt": 1762600000000 }

curl 'https://<backend-canister-id>.icp.net/api/v1/feedback/42?token=agt_…'

# 200 { "id": 42, "status": "new", "messages": [] }`,
  },
  {
    value: "web",
    label: "Web",
    caption: "The dot, the sheet and the point step, in a shadow root. No dependencies.",
    code: `import { mountAgoraWidget } from "@agora-feedback/client/widget";

mountAgoraWidget({
  endpoint: "https://<backend-canister-id>.icp.net",
  apiKey: "agp_…",
  namespace: "gym-tracker",
  accentColor: "#6D28D9",
  teamName: "Gym Tracker team",
});`,
  },
  {
    value: "swift",
    label: "SwiftUI",
    caption: "A button, a sheet and a thread view. The tokens stay in the Keychain.",
    code: `import AgoraFeedback
import SwiftUI

let agora = AgoraClient(
    endpoint: URL(string: "https://<backend-canister-id>.icp.net")!,
    apiKey: "agp_…"
)

struct RootView: View {
    var body: some View {
        ContentView()
            .agoraFeedbackButton(client: agora)
    }
}`,
  },
  {
    value: "candid",
    label: "Candid",
    caption: "Three methods, for an app that runs on the Internet Computer.",
    code: `submitFeedback : (apiKey : text, SubmitInput)
  -> (variant { ok : Receipt; err : Error });

getThread : (id : nat, token : text)
  -> (variant { ok : PublicThread; err : Error }) query;

postUserMessage : (id : nat, token : text, body : text)
  -> (variant { ok : PublicThread; err : Error });`,
  },
];

export function CodeCard() {
  const [value, setValue] = useState(SNIPPETS[0].value);
  const { code, caption } = SNIPPETS.find((s) => s.value === value)!;

  return (
    <div className="overflow-hidden rounded-xl border border-line-strong bg-surface">
      <div role="tablist" aria-label="Language" onKeyDown={onTabKey} className="flex gap-0.5 border-b border-line bg-surface-2 p-1.5">
        {SNIPPETS.map((s) => {
          const selected = s.value === value;
          return (
            <button
              key={s.value}
              type="button"
              role="tab"
              id={`code-tab-${s.value}`}
              aria-selected={selected}
              aria-controls="code-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setValue(s.value)}
              className={cn(
                "h-7 rounded-lg px-2.5 text-sm font-medium max-md:h-11 max-md:flex-1",
                selected ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
              )}
            >
              {s.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="code-panel" aria-labelledby={`code-tab-${value}`}>
        {/* The key resets the scroll position. On a narrow screen a long line wraps, so the border never cuts it. */}
        <div className="relative">
          <pre
            key={value}
            tabIndex={0}
            className="h-[250px] overflow-y-auto p-4 pb-6 font-mono text-[12px] leading-5 wrap-anywhere whitespace-pre-wrap focus-visible:-outline-offset-2 md:text-[12.5px] md:leading-[21px]"
          >
            <code>{code}</code>
          </pre>
          {/* The text fades out at the lower edge, so that the box shows no half line. */}
          <div className="pointer-events-none absolute inset-x-1 bottom-0 h-6 bg-linear-to-t from-surface to-transparent" />
        </div>
        <p className="border-t border-line px-4 py-2.5 text-[13px] leading-5 text-fg-muted">{caption}</p>
      </div>
    </div>
  );
}
