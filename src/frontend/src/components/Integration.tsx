import { useState, type ReactNode } from "react";
import type { Project } from "../api/types";
import { backendBaseUrl, IS_MOCK } from "../lib/ic";
import { REPO } from "../lib/links";
import { RADIUS, type Shape } from "./ButtonPreview";
import { CopyButton, Tabs } from "./ui";

type Lang = "script" | "npm" | "swift" | "http" | "candid";
export interface Look {
  color: string;
  shape: Shape;
}

/** This page and the files of the script tag come from the same canister. */
const siteUrl = () => (IS_MOCK ? "https://agora.example.com" : window.location.origin);

const quote = (s: string) => JSON.stringify(s);
const attribute = (s: string) => `"${s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"`;
const channel = (hex: string, at: number) => `0x${hex.slice(at, at + 2)} / 255`;

function snippets(base: string, canisterId: string, p: Project, look: Look): Record<Lang, string> {
  const key = p.apiKey;
  const submit = `${base}/api/v1/feedback?key=${key}`;
  const thread = `${base}/api/v1/feedback/$ID?token=$TOKEN`;
  const radius = RADIUS[look.shape];

  const curl = {
      submit: `curl -X POST '${submit}' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "kind": "bug",
    "message": "The timer resets when the app goes to background",
    "email": "ana@example.com",
    "metadata": { "appVersion": "1.4.2", "platform": "ios", "os": "iOS 26.1" }
  }'

# → 201 { "id": 42, "token": "agt_…", "status": "new", "createdAt": … }
# Native clients may send the key as a header instead: -H 'X-Agora-Key: ${key}'`,
      thread: `curl '${thread}'`,
      message: `curl -X POST '${base}/api/v1/feedback/$ID/messages?token=$TOKEN' \\
  -H 'Content-Type: application/json' \\
  -d '{ "body": "Still happening on 1.4.3" }'`,
  };
  const candid = {
      submit: `// From an IC app that already uses @icp-sdk/core. Generate the IDL from
// Agora's backend.did (e.g. with @icp-sdk/bindgen) and call it directly.
import { Actor, HttpAgent } from "@icp-sdk/core/agent";
import { idlFactory } from "./declarations/agora.did";

const agent = await HttpAgent.create(); // anonymous is fine: the API key authorizes
const agora = Actor.createActor(idlFactory, { agent, canisterId: "${canisterId}" });

const res = await agora.submitFeedback("${key}", {
  kind: { bug: null },        // { feature: null } | { question: null } | { general: null }
  message: "The timer resets when the app goes to background",
  title: [], name: [], email: ["ana@example.com"], userId: [],
  metadata: [["appVersion", "1.4.2"], ["platform", "web"]],
});
if ("err" in res) throw new Error(JSON.stringify(res.err));
const { id, token } = res.ok; // keep both to read replies later

// Or from the command line:
// icp canister call ${canisterId} submitFeedback '("${key}", record { kind = variant { bug }; message = "Hello"; title = null; name = null; email = null; userId = null; metadata = vec {} })' -e ic`,
      thread: `const thread = await agora.getThread(id, token); // query
if ("ok" in thread) console.log(thread.ok.status, thread.ok.messages);`,
      message: `await agora.postUserMessage(id, token, "Still happening on 1.4.3");`,
  };

  return {
    script: `<script
  defer
  src=${attribute(`${siteUrl()}/sdk/dot.js`)}
  data-endpoint=${attribute(base)}
  data-key=${attribute(key)}
  data-project=${attribute(p.id)}
  data-team=${attribute(p.name)}
  data-color=${attribute(look.color)}${radius === null ? "" : `\n  data-radius="${radius}"`}
></script>`,
    npm: `import { mountAgoraWidget } from "@agora-feedback/client/widget";

// The feedback dot shows at the right edge of each screen.
mountAgoraWidget({
  endpoint: ${quote(base)},
  apiKey: ${quote(key)},
  namespace: ${quote(p.id)},
  accentColor: ${quote(look.color)},${radius === null ? "" : `\n  radius: ${radius},`}
  teamName: ${quote(p.name)},
});`,
    swift: `import AgoraFeedback
import SwiftUI

let agora = AgoraClient(
    endpoint: URL(string: ${quote(base)})!,
    apiKey: ${quote(key)},
    store: .keychain(namespace: ${quote(p.id)})
)

struct RootView: View {
    var body: some View {
        ContentView()
            .agoraFeedbackButton(client: agora)
            .tint(Color(red: ${channel(look.color, 1)}, green: ${channel(look.color, 3)}, blue: ${channel(look.color, 5)}))
    }
}`,
    http: `# Send feedback
${curl.submit}

# Read a thread
${curl.thread}

# Post a follow-up
${curl.message}`,
    candid: `${candid.submit}

// Read a thread
${candid.thread}

// Post a follow-up
${candid.message}`,
  };
}

/** What you do before you paste the snippet. The npm package comes from the release, because it is not on npm. */
const SETUP: Partial<Record<Lang, { text: string; code: string; copy: string }>> = {
  npm: {
    text: "Install the package of this Agora version:",
    code: `npm install ${REPO}/releases/download/v${__APP_VERSION__}/agora-feedback-client.tgz`,
    copy: "Copy install command",
  },
  swift: {
    text: "In Xcode, select File, then Add Package Dependencies, and enter this address:",
    code: REPO,
    copy: "Copy package address",
  },
};

const LANGS: Array<{ value: Lang; label: string }> = [
  { value: "script", label: "Script tag" },
  { value: "npm", label: "npm" },
  { value: "swift", label: "SwiftUI" },
  { value: "http", label: "HTTP" },
  { value: "candid", label: "Candid" },
];

export function Integration({ project, canisterId, look }: { project: Project; canisterId: string; look: Look }) {
  const [lang, setLang] = useState<Lang>("script");
  const base = backendBaseUrl(canisterId);
  const code = snippets(base, canisterId, project, look)[lang];
  const setup = SETUP[lang];

  return (
    <div className="overflow-hidden rounded-xl border border-line-strong bg-surface">
      <div className="flex items-center gap-1 border-b border-line bg-surface-2 p-1.5 pr-2 max-md:py-0">
        <div className="min-w-0 flex-1 max-md:py-1.5">
          <Tabs label="Language" value={lang} onChange={setLang} tabs={LANGS} />
        </div>
        <CopyButton text={code} label="Copy snippet" toastLabel="Snippet copied" size="sm" className="max-md:-mr-2 max-md:size-11" />
      </div>
      {setup && (
        <div className="flex items-center gap-2 border-b border-line py-2 pr-2 pl-4 text-xs">
          <div className="min-w-0 flex-1">
            <p className="text-fg-muted">{setup.text}</p>
            <code className="mt-1 block font-mono [overflow-wrap:anywhere]">{setup.code}</code>
          </div>
          <CopyButton text={setup.code} label={setup.copy} toastLabel="Copied" size="sm" />
        </div>
      )}
      <pre className="max-h-[420px] overflow-auto p-4 font-mono text-xs leading-[1.6] text-fg" tabIndex={0}>
        <code>{code}</code>
      </pre>
      <div className="space-y-1 border-t border-line px-4 py-2 text-xs text-fg-muted">
        {lang === "script" && (
          <>
            <p>Paste this tag in the HTML of each page of your app, or one time in its layout.</p>
            <p className="[overflow-wrap:anywhere]">
              If your app has a Content Security Policy, add <code className="font-mono text-fg">{siteUrl()}</code> to{" "}
              <code className="font-mono text-fg">script-src</code> and <code className="font-mono text-fg">{base}</code> to{" "}
              <code className="font-mono text-fg">connect-src</code>.
            </p>
          </>
        )}
        {lang === "http" ? <Guide path="docs/API.md">API reference</Guide> : <Guide path="docs/INTEGRATION.md">Integration guide</Guide>}
      </div>
    </div>
  );
}

function Guide({ path, children }: { path: string; children: ReactNode }) {
  return (
    <a
      href={`${REPO}/blob/main/${path}`}
      target="_blank"
      rel="noreferrer noopener"
      className="font-medium text-fg underline underline-offset-[3px]"
    >
      {children}
    </a>
  );
}
