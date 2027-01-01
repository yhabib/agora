# Integrating Agora into your apps

This guide shows how to send feedback from your apps to your Agora, and how your users see your replies inside the app. For a web app, one script tag is sufficient.

| Your app | Use |
|---|---|
| Any web page | [The script tag](#web-the-script-tag) |
| A web app with a bundler, or your own form | [The npm package](#web-the-npm-package), also with [React](#react) and [React Native](#react-native) |
| iOS or macOS | [The Swift package](#ios--macos-swiftui) |
| All others | [Plain HTTP](#plain-http--curl) |
| A canister | [Candid](#internet-computer-apps-candid) |

The full HTTP contract is in [API.md](API.md). The client SDKs live in [`sdk/js`](../sdk/js) and [`sdk/swift`](../sdk/swift).

## How it works

```
 your app ──submit(kind, message, …)──▶ Agora ──▶ shows up in your inbox
          ◀── { id, token } ─────────── (stored on the device)

 you reply in the Agora admin ──▶ thread gets a "team" message

 your app ──getThread(id, token)──▶ Agora ──▶ shows the reply, unread badge
          ──reply(id, token, body)─▶ Agora ──▶ thread marked unread for you
```

- Each **project** (one per app) has a publishable **API key** (`agp_…`). The key can only *create* feedback.
- Each submission returns a **thread token** (`agt_…`). The token is returned only once. The SDKs store it on the device. It gives read and reply access to that one thread, and to nothing else.
- Users don't need an account. "Their" threads are the ones whose tokens are stored on their device.

## 1. Create a project and copy its key

1. Open the Agora admin and sign in.
2. **New project**: enter a name and an id slug (for example `my-app`) and pick a color.
3. Open the project and copy its **API key** (`agp_` + 32 hex characters).
4. Optional, for web apps: set **allowed origins** (for example `https://app.example.com`). Browser requests from other origins are then rejected with `origin_not_allowed`. Native apps send no `Origin` and are not affected.
5. Copy the snippet for your app. The project page fills in your addresses and your key.

An Agora install has two addresses, because it has two canisters:

| Address | What it is |
|---|---|
| `https://<your-agora>.icp.net` | The admin page that you open in the browser. It also serves the script tag. |
| `https://<your-backend>.icp.net` | The backend. Your apps send feedback to it. In the options its name is **endpoint**. |

On a local network, the endpoint is `http://<backend-canister-id>.localhost:8000`. The port can be different.

You can rotate the key from the project page if it gets abused. The old key stops working immediately, so ship the new key in an app update soon after. An app with the old key cannot send feedback, and the dot says that feedback is not available. Existing thread tokens keep working after a rotation. However, the SDKs namespace their storage by key prefix by default. **Set a fixed namespace (see below) if you expect to rotate keys.**

## 2. Integrate

### Web: the script tag

Paste this tag in the HTML of each page of your app, or one time in its layout. The project page in Agora has the tag with your values.

```html
<script
  defer
  src="https://<your-agora>.icp.net/sdk/dot.js"
  data-endpoint="https://<your-backend>.icp.net"
  data-key="agp_…"
  data-project="my-app"
  data-team="My team"
></script>
```

Open your app. A half dot shows at the right edge of the screen. It is large for a new person, and small after the first open. Press it, write a message and send it. The message is now in your inbox. Answer it there: the dot turns orange, and the panel shows your answer. The dot looks for new answers at most one time in 5 minutes.

If the panel says "Feedback is not available now.", open the console of the browser. It names the cause: `invalid_key` (the key is wrong), `origin_not_allowed` (the project does not accept the origin of your page) or `project_archived`.

A person can hide the dot. So also add a button to your settings or your menu. It needs no code:

```html
<button data-agora-open>Feedback</button>
```

#### Attributes of the tag

| Attribute | Default | |
|---|---|---|
| `data-endpoint` | necessary | The address of your backend |
| `data-key` | necessary | The API key of the project |
| `data-project` | the start of the key | A fixed name for the storage on the device. Use the id of the project. Without it, users lose their threads when you rotate the key. |
| `data-team` | `Team` | The name on your replies |
| `data-app-version` | | The version of your app. It goes with each message. |
| `data-user` | | Your own reference for the signed-in user. It goes with each message. |
| `data-color` | the text color | Color of the Send button and of the pill |
| `data-radius` | round | Corner radius of the controls in px |
| `data-font` | system font | A CSS font family. `inherit` uses the font of your page. |
| `data-theme` | `auto` | `light`, `dark`, or `auto`: as your page is |
| `data-launcher` | `edge` | `pill` is a button with a label in the corner. `icon` is a circle. |
| `data-side` | `right` | `left` puts the dot or the pill at the left. |
| `data-lang` | `en` | `es` shows the dot in Spanish. |
| `data-point` | `controls` | What a person can point at. See [What the dot sends](#what-the-dot-sends). `labels` or `false`. |
| `data-email` | `true` | `false` removes the email field. |
| `data-intro` | `auto` | The large half dot for a new person, and the first note next to it, one time on each device. `false`: no large half dot and no note. `manual`: the note shows only when your code calls `introduce()`. |
| `data-shortcut` | `Alt+Shift+F` | The keys that open the panel. `false` turns them off. |
| `data-hidden` | | Hides the dot. A `data-agora-open` button still opens the panel. |

#### Use it from your code

When the dot is ready, the page gets the event `agora:ready`, and `window.agoraFeedback` has the [methods](https://github.com/yhabib/agora/blob/main/sdk/js/README.md#methods) of the dot:

```html
<script>
  window.addEventListener("agora:ready", () => {
    window.agoraFeedback.open("new"); // or close(), setHidden(true), refresh(), and more
  });
</script>
```

#### Content Security Policy

If your app has a Content Security Policy, add these two addresses:

| Directive | Value |
|---|---|
| `script-src` | `https://<your-agora>.icp.net` |
| `connect-src` | `https://<your-backend>.icp.net` |

- If your policy uses a nonce, put the nonce on the tag. Then the address in `script-src` is not necessary.
- `style-src` needs no change in Safari 16.4, Firefox 101 and later, and in Chrome. Older browsers need `'unsafe-inline'`.
- The dot does not work with `require-trusted-types-for 'script'`. Your page then works without the dot.

#### Loading, cache and upgrades

- `dot.js` is less than 1 KB. It loads the dot (about 12 KB after gzip). The panel loads only when a person needs it: on a press, when the pointer is on the dot, or for a new reply.
- `defer` lets your page show first. If Agora does not answer, the page works without the dot, and the console shows a warning.
- Browsers keep `dot.js` for one hour. So after an upgrade of Agora, a page that loads one hour later has the new dot. You change nothing in your apps.
- Do not add an `integrity` attribute. The file changes with an upgrade, and the browser then blocks it.

### Web: the npm package

Use the package if your app has a bundler and you want TypeScript types, callbacks or your own form. The package is not on npm at this time. Install it from a [release](https://github.com/yhabib/agora/releases) of Agora:

```sh
npm install https://github.com/yhabib/agora/releases/download/v0.1.1/agora-feedback-client.tgz
```

To update it, run the command again with the version of the newer release.

<details>
<summary>From a clone of the repository</summary>

Run this command in the clone, with the folder that has the `package.json` of your app:

```sh
bash scripts/pack-sdk.sh ../my-app
```

The script builds the package, writes `vendor/agora-feedback-client.tgz` in your app, and installs it there. Commit the tarball, `package.json` and `package-lock.json`.

</details>

If your app has a Content Security Policy, `connect-src` must include the endpoint. The bundler puts the package in the files of your app, so `script-src 'self'` and `style-src 'self'` are sufficient.

Add the dot. Call `mountAgoraWidget` one time, in the file that starts your app. A second call replaces the first dot:

```ts
import { mountAgoraWidget } from "@agora-feedback/client/widget";

mountAgoraWidget({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…",
  namespace: "my-app",                  // keeps stored threads across key rotations
  defaultMetadata: { appVersion: "1.4.2" },  // goes with each message
  teamName: "My team",              // the name on your replies
  accentColor: "#6d28d9",                    // the color and font of your app
  fontFamily: "inherit",
});
```

This adds a small half dot at the right edge of each screen, and a panel, with styles isolated in a shadow DOM. The panel also shows your replies, and the dot turns orange for a new one. No other code is necessary.

The person can hide the dot. So also add a button to your settings or your menu:

```html
<button data-agora-open>Feedback</button>
```

See [`sdk/js/README.md`](../sdk/js/README.md) for every option.

### What the dot sends

The dot sends the message, its kind, metadata, and the email address if the person writes one. Before the person sends, "What is sent with it" in the panel shows the metadata, and the `userId` if you pass one.

- In each browser, the SDK adds `platform`, `os`, `browser`, `locale`, `timezone` and `url` (origin and path only).
- The dot adds `viewport` (the size of the page) and `display` (`browser` or `installed`).
- `screen` is the name of the current screen. The dot has it only if you give it.
- `about` and `aboutIn` come from the point step. The person presses "Point at it" and then a thing in your app. `about` is the name of that thing, and `aboutIn` is its section.

Two attributes in your HTML give good names:

```html
<section data-agora-region="Workout">
  <div data-agora-label="Rest timer">01:30</div>
</section>
```

`data-agora-region` names a screen or a section. The first visible one is the value of `screen`. `data-agora-label` names one thing. Without a label, the dot uses the label of a button, a link or a field (for example “Save” button), or a general word such as "Text". It never sends a value that the person typed.

A label of a button can hold private data, for example the name of a child. Then set `data-point="labels"` on the script tag, or pass `point: "labels"` to `mountAgoraWidget`. The dot then reads only your `data-agora-label`. With `false` there is no point step.

The [metadata table](API.md#metadata-keys-of-the-sdks) lists all the keys.

### Your own form

If you want your own form and no dot, use the npm package and make a client:

```ts
import { createAgora } from "@agora-feedback/client";

export const agora = createAgora({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…",
  namespace: "my-app",
  defaultMetadata: { appVersion: "1.4.2" },
});

export function sendFeedback(message: string) {
  return agora.submit({ kind: "bug", message, email: "ana@example.com" });
}
```

If you want the two, make only one client, and give it to the dot: `mountAgoraWidget({ client: agora, teamName: "My team" })`. The dot then uses the namespace and the `defaultMetadata` of that client, not values in its own call.

### React

These samples are for Vite. Put the two values in the file `.env` of the app, and set them also where you build the app:

```sh
VITE_AGORA_URL=https://<your-backend>.icp.net
VITE_AGORA_KEY=agp_…
```

If a value is missing, `createAgora` throws an error and the page is blank. Both values are public, so you can commit the file.

**With the dot**, mount it one time in the root component:

```tsx
import { useEffect } from "react";
import { createAgora } from "@agora-feedback/client";
import { mountAgoraWidget } from "@agora-feedback/client/widget";

export const agora = createAgora({
  endpoint: import.meta.env.VITE_AGORA_URL,
  apiKey: import.meta.env.VITE_AGORA_KEY,
  namespace: "my-app",
  defaultMetadata: { appVersion: "1.4.2" },
});

export function App() {
  useEffect(() => {
    const widget = mountAgoraWidget({ client: agora, teamName: "My team" });
    return () => widget.destroy();
  }, []);

  return <button data-agora-open>Feedback</button>;
}
```

The dot sets `data-agora-unread` to the number of new replies on each `data-agora-open` element. Use it in your CSS to show a badge, as in the [JS README](../sdk/js/README.md#give-people-a-second-way-in). If you need the number in React, pass `onUnreadChange: setUnread` to `mountAgoraWidget`.

**Without the dot**, for your own list of threads, copy the `useAgoraThreads()` hook from the [JS README](../sdk/js/README.md#react). It is a recipe, and the package does not export it. Do not use it together with the dot. The two do not share their checks, so the app makes more requests, and the count of the hook does not change when the person reads a reply in the panel.

### React Native

Use the same package and pass `AsyncStorage` (or a secure-store adapter) as `storage`:

```ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAgora } from "@agora-feedback/client";
import { Platform } from "react-native";

export const agora = createAgora({
  endpoint: "https://<your-backend>.icp.net",
  apiKey: "agp_…",
  namespace: "my-app",
  storage: AsyncStorage,
  defaultMetadata: { platform: Platform.OS },
});
```

### iOS / macOS (SwiftUI)

In Xcode, choose File → Add Package Dependencies…, enter `https://github.com/yhabib/agora`, keep the dependency rule **Up to Next Major Version** with `0.1.1`, and add the **AgoraFeedback** product to your app target.

Make one client, and share it:

```swift
import AgoraFeedback
import Foundation

extension AgoraClient {
    static let shared = AgoraClient(
        endpoint: URL(string: "https://<your-backend>.icp.net")!,
        apiKey: "agp_…",
        store: .keychain(namespace: "my-app")  // keeps stored threads across key rotations
    )
}
```

Then add the button. It opens the feedback sheet, which has the form and the replies. It shows an orange badge for a new reply. No other code is necessary.

```swift
import AgoraFeedback
import SwiftUI

struct RootView: View {
    var body: some View {
        HomeView()
            .agoraFeedbackButton(client: .shared)
    }
}
```

In a `TabView`, apply it to the content of a tab. For a row in a `List`, use this button in place of the modifier:

```swift
AgoraFeedbackButton(client: .shared, style: .row, teamName: "My team")
```

To open the sheet from your own control, make a model and present `AgoraFeedbackSheet`:

```swift
struct SettingsView: View {
    @StateObject private var feedback = AgoraThreadsModel(client: .shared)
    @State private var showsFeedback = false

    var body: some View {
        Button("Send Feedback") { showsFeedback = true }
            .sheet(isPresented: $showsFeedback) {
                AgoraFeedbackSheet(model: feedback, teamName: "My team")
            }
    }
}
```

Tokens are stored in the Keychain. Metadata (app version and build, bundle id, platform, OS version, device model, locale, time zone) is collected automatically. See [`sdk/swift/README.md`](../sdk/swift/README.md) for the form and the list of threads as separate views, and for the Help menu on macOS.

### Plain HTTP / cURL

Send credentials as **query parameters**. The IC HTTP gateway answers CORS preflights itself and does not allow custom headers, so browsers block `X-Agora-Key` / `X-Agora-Token`. Server-side callers can use either the headers or the query parameters.

```sh
BASE=https://<your-backend>.icp.net/api/v1

# Submit
curl -s -X POST "$BASE/feedback?key=agp_…" \
  -H 'Content-Type: application/json' \
  -d '{"kind":"bug","message":"The timer resets","metadata":{"appVersion":"1.4.2"}}'
# → 201 {"id":42,"token":"agt_…","status":"new","createdAt":1762600000000}

# Read the thread
curl -s "$BASE/feedback/42?token=agt_…"

# Follow up as the user
curl -s -X POST "$BASE/feedback/42/messages?token=agt_…" \
  -H 'Content-Type: application/json' -d '{"body":"Still happening on 1.4.3"}'
```

Errors always look like `{"error":{"code":"rate_limited","message":"…"}}`. The codes are listed in [API.md](API.md#conventions).

### Internet Computer apps (Candid)

If your app is a canister or a frontend that already has an agent, you can call the backend's public Candid methods directly:

```candid
submitFeedback : (apiKey : text, SubmitInput) -> (variant { ok : Receipt; err : Error });
getThread      : (id : nat, token : text) -> (variant { ok : PublicThread; err : Error }) query;
postUserMessage: (id : nat, token : text, body : text) -> (variant { ok : PublicThread; err : Error });
```

**From a browser or Node frontend** with `@icp-sdk/core`:

```ts
import { Actor, HttpAgent } from "@icp-sdk/core/agent";
import { IDL } from "@icp-sdk/core/candid";

// Only the public part of src/backend/backend.did. You can also generate full bindings with @icp-sdk/bindgen.
const idlFactory: IDL.InterfaceFactory = ({ IDL }) => {
  const Kind = IDL.Variant({ bug: IDL.Null, feature: IDL.Null, question: IDL.Null, general: IDL.Null });
  const Status = IDL.Variant({ new: IDL.Null, planned: IDL.Null, inProgress: IDL.Null, done: IDL.Null, declined: IDL.Null });
  const Author = IDL.Variant({ user: IDL.Null, admin: IDL.Null });
  const Error = IDL.Variant({
    notAuthorized: IDL.Null, notFound: IDL.Null, invalid: IDL.Text, conflict: IDL.Text, rateLimited: IDL.Null,
  });
  const Message = IDL.Record({ id: IDL.Nat, author: Author, body: IDL.Text, createdAt: IDL.Int });
  const PublicThread = IDL.Record({
    id: IDL.Nat, projectId: IDL.Text, kind: Kind, status: Status, title: IDL.Text, message: IDL.Text,
    messages: IDL.Vec(Message), createdAt: IDL.Int, updatedAt: IDL.Int,
  });
  const SubmitInput = IDL.Record({
    kind: Kind, message: IDL.Text, title: IDL.Opt(IDL.Text), name: IDL.Opt(IDL.Text),
    email: IDL.Opt(IDL.Text), userId: IDL.Opt(IDL.Text), metadata: IDL.Vec(IDL.Tuple(IDL.Text, IDL.Text)),
  });
  const Receipt = IDL.Record({ id: IDL.Nat, token: IDL.Text });
  return IDL.Service({
    submitFeedback: IDL.Func([IDL.Text, SubmitInput], [IDL.Variant({ ok: Receipt, err: Error })], []),
    getThread: IDL.Func([IDL.Nat, IDL.Text], [IDL.Variant({ ok: PublicThread, err: Error })], ["query"]),
    postUserMessage: IDL.Func([IDL.Nat, IDL.Text, IDL.Text], [IDL.Variant({ ok: PublicThread, err: Error })], []),
  });
};

// The TypeScript type of the methods that this sample calls.
interface Agora {
  submitFeedback(apiKey: string, input: {
    kind: { bug: null } | { feature: null } | { question: null } | { general: null };
    message: string; title: [] | [string]; name: [] | [string];
    email: [] | [string]; userId: [] | [string]; metadata: [string, string][];
  }): Promise<{ ok: { id: bigint; token: string } } | { err: object }>;
}

const agent = await HttpAgent.create({ host: "https://icp-api.io" });
const agora = Actor.createActor<Agora>(idlFactory, { agent, canisterId: "<backend-canister-id>" });

const res = await agora.submitFeedback("agp_…", {
  kind: { bug: null },
  message: "The timer resets",
  title: [], name: [], email: ["ana@example.com"], userId: [],
  metadata: [["appVersion", "1.4.2"], ["platform", "web"]],
});
if ("ok" in res) saveReceipt({ id: Number(res.ok.id), token: res.ok.token });
```

**From a Motoko canister:**

```motoko
let agora = actor ("<backend-canister-id>") : actor {
  submitFeedback : (Text, {
    kind : { #bug; #feature; #question; #general };
    message : Text; title : ?Text; name : ?Text; email : ?Text; userId : ?Text;
    metadata : [(Text, Text)];
  }) -> async { #ok : { id : Nat; token : Text }; #err : { #notAuthorized; #notFound; #invalid : Text; #conflict : Text; #rateLimited } };
};
```

Some details differ from HTTP:

| | HTTP | Candid |
|---|---|---|
| Timestamps | **milliseconds** since epoch | **nanoseconds** since epoch (`Time.now()`), so divide by 1,000,000 for a JS `Date` |
| Message author | `"team"` / `"user"` | `#admin` / `#user` |
| Bad API key or wrong token | `invalid_key` / `invalid_token` (401) | `#notAuthorized` |
| Archived project | `project_archived` (403) | `#invalid "project is archived"` |
| Unknown id | `not_found` (404) | `#notFound` |
| Over the rate limit | `rate_limited` (429) | `#rateLimited` |
| Submit response | `{ id, token, status, createdAt }` | `{ id; token }` |
| Reply response | `{ message }` | the whole updated `PublicThread` |
| Origin allowlist | enforced on the `Origin` header | not applicable |
| Honeypot (`website`) | supported | not part of `SubmitInput` |

`getThread` is a query, so it is fast but its response is not certified. Use an update call, or the HTTP API (which is always certified), if you need certified data.

## 3. How replies reach users

Agora does not send push notifications. The app asks for replies:

1. **On submit**, store `{ id, token }` on the device. The SDKs do this for you, in `localStorage`/`AsyncStorage` for JS and the Keychain for Swift.
2. **On app launch, when the app returns to the foreground, and when the feedback screen opens**, fetch the stored threads with `checkForReplies()` (JS) or `myThreads()` / `unreadReplyCount()` (Swift). The SDKs fetch all threads in parallel.
3. **Show an unread badge.** A team message is unread when it is newer than the last one the user saw. The SDKs track this with server timestamps, so device clocks don't matter.
4. **When the user opens a thread**, call `markSeen(id)`. `AgoraThreadsView` and the web widget do this automatically.
5. **The user can answer** with `reply(id, body)`. The thread then shows as unread in your Agora inbox.

Avoid polling in a tight loop. Once per launch or foreground, plus pull-to-refresh, is plenty. Every HTTP request runs as an update call. Reads have no limit, but each check makes one request for each stored thread.

If the server answers `not_found` or `invalid_token` for a stored thread (for example because you deleted it), the SDKs drop it from the device.

A user only sees their threads on the device that sent them. Tokens are not synced. If you need cross-device history, store `{ id, token }` in your own backend next to the user's account, and pass `token` explicitly to `getThread`/`reply`.

### When the user signs out

The threads stay on the device after your user signs out of your app. On a shared device, the next person can then open the threads of the last user. So remove them when the user signs out. The feedback stays in Agora.

**With the dot:**

```ts
await window.agoraFeedback?.client.clear(); // before you load the page for the next person
```

With the npm package, call `clear()` on your client: `await agora.clear()`. Then load the page again, because the panel can still show an open thread until then. Do the same in the other tabs of your app. With the script tag, `window.agoraFeedback` is there only after the event `agora:ready`, so wait for it if the page is new.

**With Swift:**

```swift
try await AgoraClient.shared.forgetAll()
```

If you have an `AgoraThreadsModel`, then call `await feedback.refresh()`, or it keeps the old list.

## 4. Privacy and security

- **The API key is publishable**, like a Stripe publishable key. Anyone who extracts it from your app can submit feedback to that project and nothing more. Limit abuse with allowed origins on web, rate limits, and key rotation.
- **Thread tokens are bearer secrets for one thread.** Treat them like session tokens. Store them in the Keychain or secure storage where possible. Never log them, put them in analytics, or include them in URLs you share.
- **Don't put secrets or sensitive personal data in `metadata`.** Metadata is shown in plain text in the admin. Prefer stable, non-identifying values such as app version, OS, locale and screen. The JS SDK strips query strings and hashes from the automatic `url`.
- **Email and name are optional.** Ask for them only if you want to reply outside the app. Let users know what you collect.
- The honeypot field `website` must stay empty for humans. Hide it from people and assistive technology (the JS widget does this). When it is filled in, the server returns a fake `201` and stores nothing.

## 5. Limits

| What | Limit |
|---|---|
| Request body (HTTP) | 16 KB |
| `message` | 1 to 5,000 characters (trimmed), and the full body 16 KB at most |
| `title` / `name` / `email` / `userId` | ≤ 200 / 100 / 254 / 200 characters (email must contain `@`) |
| `metadata` | ≤ 20 keys, key ≤ 50 characters, value ≤ 500 characters. The SDKs apply these limits for you. |
| Follow-up `body` | 1 to 5,000 characters (trimmed), and the full body 16 KB at most |
| Submissions | 5 per minute and 50 per day per project |
| Follow-ups | 20 per hour per thread, 60 per hour per project, and 10 in a row with no reply from the team |
| Size of a thread | 200 messages or 1 MB of text. After that, the user must send new feedback. |
| Global | 300 writes per minute across all projects (submissions and follow-ups, over HTTP and Candid). Reads are not limited. |

An English letter uses 1 byte, but most emoji use 4 or more. So a message of 5,000 emoji is too large, and the server answers `payload_too_large` (HTTP 413).

Over a rate limit you get `rate_limited` (HTTP 429) or `#rateLimited` (Candid). Show a "try again later" message and keep the user's text so they don't lose it. If a thread has no room, a follow-up gets `bad_request` (HTTP) or `#invalid` (Candid), and `message` says what the user must do.
